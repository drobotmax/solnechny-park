"""Switch between a live park session and the night through the visible pause menu."""
import json
import os
import tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8931").rstrip("/")
OUT = Path(os.environ.get("PARK_PAUSE_OUT", tempfile.mkdtemp(prefix="park-pause-")))
OUT.mkdir(parents=True, exist_ok=True)
SNAPSHOT = """() => ({mode:__game.mode, ride:__outing.state.mode, money:__outing.state.money,
  position:[__car.x,__car.z,__car.heading], view:[__cam.yaw,__cam.orbit,__cam.dist],
  vehicle:__outing.state.vehicle?.kind, wave:__survival.state.wave, score:__survival.state.score,
  health:__survival.state.health, nightTime:__survival.state.time, milk:__game.milk,
  time:__game.time, bottles:__game.bottles.map(b=>[b.x,b.z]), train:__train.distance})"""


def open_park(page, tour=None):
    suffix = "&tour=" + tour if tour else ""
    page.goto(BASE + "/park.html?outingtest=1&sound=0" + suffix, wait_until="domcontentloaded", timeout=120000)
    page.wait_for_function("window.__outing && !document.querySelector('#walk').disabled", polling=150, timeout=120000)


def press_button(page, selector, touch=False):
    button = page.locator(selector)
    if touch:
        button.tap()
    else:
        button.focus()
        button.press("Enter")


def pause(page, touch=False):
    if touch:
        page.locator("#menu").tap()
    else:
        page.keyboard.press("Escape")
    expect(page.locator("#title")).to_have_text("Пауза")
    expect(page.locator("#menuStarts")).to_be_hidden()


def switch(page, label, touch=False):
    button = page.locator("#switchMode")
    expect(button).to_be_visible()
    expect(button).to_be_enabled()
    expect(button).to_contain_text(label)
    # Read the resumed simulation at the end of the real button event, before the next frame.
    page.evaluate(f"""() => {{
      const read={SNAPSHOT};
      document.querySelector('#switchMode').addEventListener('click', () => {{window.lastSwitch=read();}}, {{once:true}});
    }}""")
    press_button(page, "#switchMode", touch)
    expect(page.locator("#overlay")).to_be_hidden()
    return page.evaluate("lastSwitch")


def round_trip(page, touch=False):
    open_park(page, "boats")
    page.wait_for_function("__outing.prompt()?.id==='catamaran'")
    if touch:
        page.locator("#outingAction").tap()
    else:
        page.keyboard.press("e")
    page.wait_for_function("__outing.state.mode==='sail'")
    pause(page, touch)
    day = page.evaluate(SNAPSHOT)
    assert day["money"] == 510 and day["vehicle"] == "catamaran"
    page.evaluate("window.heldWalk=__outing")
    page.screenshot(path=str(OUT / ("walk-touch.png" if touch else "walk-desktop.png")))
    assert switch(page, "зомби-режим", touch)["mode"] == "survival"
    press_button(page, "#survivalNext", touch)
    page.wait_for_function("__survival.state.wave>=1")
    pause(page, touch)
    night = page.evaluate(SNAPSHOT)
    page.screenshot(path=str(OUT / ("night-touch.png" if touch else "night-desktop.png")))
    back = switch(page, "Вернуться к прогулке", touch)
    assert back["mode"] == "walk"
    for key in ("ride","money","vehicle","position","view","train"):
        assert back[key] == day[key], (key, day[key], back[key])
    assert page.evaluate("heldWalk===__outing")
    expect(page.locator("#survivalHud")).to_be_hidden()
    expect(page.locator("#outingMoney")).to_have_text("510 ₽")
    page.wait_for_timeout(450)
    assert page.evaluate("__survival.state.time") == night["nightTime"]
    pause(page, touch)
    again = switch(page, "Продолжить зомби-режим", touch)
    assert again["mode"] == "survival"
    for key in ("wave","score","health","nightTime","position","view","train"):
        assert again[key] == night[key], (key, night[key], again[key])
    expect(page.locator("#survivalHud")).to_be_visible()
    pause(page, touch)
    assert switch(page, "Вернуться к прогулке", touch)["money"] == 510
    assert page.evaluate("document.querySelector('#c').getContext('webgl2').getError()") == 0
    return {"vehicle":back["vehicle"],"wallet":back["money"],"resumedWave":again["wave"]}


def stroller_round_trip(page, mode):
    open_park(page)
    press_button(page, "#" + mode)
    page.wait_for_function("mode=>__game.mode===mode", arg=mode)
    pause(page)
    old = page.evaluate(SNAPSHOT)
    switch(page, "зомби-режим")
    page.wait_for_timeout(450)
    pause(page)
    back = switch(page, "Молоко для малыша" if mode == "play" else "свободному заезду")
    assert back["mode"] == mode
    for key in ("time","milk","bottles","position","view","train"):
        assert old[key] == back[key], (mode, key, old[key], back[key])


def rejected_day_save(page):
    open_park(page, "skating")
    page.keyboard.press("e")
    expect(page.locator("#clubBuySkates")).to_be_enabled()
    # Let a genuine write fail after the player has switched to the night.
    page.evaluate("""() => {
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(row,key) {
        const req=put.apply(this,arguments);
        if(this.name==='walk' && key==='current' && row.data.club.owned) {
          IDBObjectStore.prototype.put=put;
          document.querySelector('[data-menu-view="home"]').click();
          document.querySelector('#switchMode').click();
          this.transaction.abort();
          window.abortedDay=true;
        }
        return req;
      };
    }""")
    press_button(page, "#clubBuySkates")
    page.wait_for_function("window.abortedDay && __game.mode==='survival'")
    pause(page)
    expect(page.locator("#walkSaveStatus")).to_contain_text("Не удалось сохранить")
    back = switch(page, "прогулке")
    assert back["money"] == 600 and not page.evaluate("__outing.club.state.owned")


def night_first(page):
    open_park(page)
    press_button(page, "#survive")
    page.wait_for_function("__game.mode==='survival'")
    pause(page)
    assert switch(page, "прогулке")["mode"] == "walk"
    pause(page)
    assert switch(page, "Продолжить зомби-режим")["mode"] == "survival"



def return_during_conflict(browser, cancel=False):
    from profile_browser import wait_record

    context = browser.new_context()
    old = context.new_page()
    open_park(old, "boats")
    pause(old)
    wait_record(old, money=600)

    newer = context.new_page()
    open_park(newer, "skating")
    newer.keyboard.press("e")
    press_button(newer, "#clubBuySkates")
    wait_record(newer, money=240, owned=True)
    newer.close()
    old.bring_to_front()

    # Interrupt an actual stale-write recovery after the profile read starts
    # and before its authoritative result is available to the menu.
    old.evaluate("""cancel => {
      const getAll=IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll=function(...args) {
        const req=getAll.apply(this,args);
        if(this.name==='photos' && this.transaction.db.name==='solnechny-park-walk') {
          IDBObjectStore.prototype.getAll=getAll;
          const menu=document.querySelector('#menu'), swap=document.querySelector('#switchMode');
          window.rejectedRide=__outing.state.mode;
          menu.click();
          swap.click();
          menu.click();
          swap.click();
          window.whileRecovering=__game.mode;
          if (cancel) {
            document.querySelector('#walk').click();
            menu.click();
          }
        }
        return req;
      };
    }""", cancel)
    press_button(old, "#walk")
    old.keyboard.press("e")
    old.wait_for_function("window.whileRecovering", polling=100)
    assert old.evaluate("rejectedRide") == "sail"
    assert old.evaluate("whileRecovering") == "menu"
    if cancel:
        expect(old.locator("#walkSaveStatus")).to_contain_text("другой вкладке")
        expect(old.locator("#walk")).to_have_text("Продолжить выживание")
        assert old.evaluate("__game.mode") == "menu"
        press_button(old, "#switchMode")
    old.wait_for_function("__game.mode==='walk' && __outing.state.money===240 && __outing.club.state.owned")
    assert old.evaluate("__outing.state.mode") == "walk"
    wait_record(old, money=240, owned=True)
    context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        errors = []
        results = {}
        for case in ("desktop","touch","play","free","night-first","save-abort"):
            touch = case == "touch"
            page = browser.new_page(viewport={"width":390 if touch else 1100,"height":844 if touch else 720},
                                    has_touch=touch, is_mobile=touch)
            page.on("pageerror", lambda error: errors.append(str(error)))
            if case in ("desktop","touch"):
                results[case] = round_trip(page, touch)
            elif case in ("play","free"):
                stroller_round_trip(page, case)
            elif case == "night-first":
                night_first(page)
            else:
                rejected_day_save(page)
            page.close()
            print(case, "passed", flush=True)
        return_during_conflict(browser)
        return_during_conflict(browser, cancel=True)
        print("concurrent-return passed", flush=True)
        browser.close()
        assert not errors, errors
        (OUT / "results.json").write_text(json.dumps(results,indent=2)+"\n")
