"""Exercise the persisted walk through public controls in native desktop and touch Chrome."""

import json
import os
from pathlib import Path
import tempfile

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright


BASE = os.environ.get("PARK_URL", "http://127.0.0.1:8929").rstrip("/")
OUT = Path(os.environ.get("PARK_PROFILE_OUT", tempfile.mkdtemp(prefix="park-profile-")))
READ_CHECKPOINT = """async () => {
  if (!(await indexedDB.databases()).some(db=>db.name==='solnechny-park-walk')) return null;
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('solnechny-park-walk');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result, tx=db.transaction('walk','readonly');
      const row=tx.objectStore('walk').get('current');
      tx.oncomplete=()=>{db.close();resolve(row.result??null);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  });
}"""


def open_map(page, tour=None):
    path = "/park.html?outingtest=1&sound=0"
    page.goto(BASE + path + ("&tour=" + tour if tour else ""), wait_until="domcontentloaded")
    page.wait_for_function("window.__stats?.streaming && window.__outing", timeout=90000)


def read_record(page):
    return page.evaluate(READ_CHECKPOINT)


def wait_record(page, *, money=None, owned=None, equipped=None, cleared=None, cone=None, after=0):
    predicate = f"""async expected => {{
      const row=await ({READ_CHECKPOINT})();
      const data=row?.data, club=data?.club, errand=club?.errand;
      return row?.version===1 && row.revision>expected.after && Number.isFinite(row.savedAt) &&
        (expected.money==null || data?.money===expected.money) &&
        (expected.owned==null || club?.owned===expected.owned) &&
        (expected.equipped==null || club?.equipped===expected.equipped) &&
        (expected.cleared==null || errand?.cleared===expected.cleared) &&
        (expected.cone==null || errand?.index===expected.cone);
    }}"""
    hint = dict(money=money, owned=owned, equipped=equipped, cleared=cleared, cone=cone, after=after)
    try:
        page.wait_for_function(predicate, arg=hint, timeout=20000, polling=110)
    except PlaywrightTimeout as error:
        raise AssertionError({"expected":hint,"saved":read_record(page)}) from error
    return read_record(page)


def enter_walk(page, *, touch=False):
    start = page.locator("#walk")
    (start.tap if touch else start.click)()
    page.wait_for_function("__game.mode==='walk'")


def touch_or_press(page, *, touch=False):
    if touch:
        page.locator("#outingAction").tap()
    else:
        page.keyboard.press("e")


def place(page, target):
    """Move the fixture to an interaction point while leaving game rules active."""
    page.evaluate("""p=>Object.assign(__car,{x:p.x,z:p.z,heading:p.heading??0,v:0})""", target)


def club_state(page):
    return page.evaluate("""()=>({
      money:__outing.state.money, mode:__outing.state.mode,
      owned:__outing.club.state.owned, equipped:__outing.club.state.equipped,
      cleared:__outing.club.state.errand.cleared, cone:__outing.club.state.errand.index
    })""")


def open_club(page, *, touch=False):
    page.wait_for_function("__outing.prompt()?.id==='skating-club'", timeout=10000)
    touch_or_press(page, touch=touch)
    expect(page.locator("#menuClub")).to_be_visible(timeout=10000)


def continue_from_club(page, *, touch=False):
    if page.evaluate("__game.mode==='walk'"):
        return
    nav = page.locator('[data-menu-view="home"]')
    if nav.is_visible() and page.locator("#walk").is_hidden():
        (nav.tap if touch else nav.click)()
    enter_walk(page, touch=touch)


def buy_and_equip(page, *, touch=False):
    open_club(page, touch=touch)
    button = page.locator("#clubBuySkates")
    expect(button).to_be_enabled()
    (button.tap if touch else button.click)()
    page.wait_for_function("__outing.club.state.owned")
    button = page.locator("#clubEquip")
    expect(button).to_be_enabled()
    (button.tap if touch else button.click)()
    page.wait_for_function("__outing.club.state.equipped")


def check_no_errors(page, page_errors):
    status = page.evaluate("""() => {
      const gl=document.querySelector('#c').getContext('webgl2');
      return [gl.getError(),gl.isContextLost(),__stats.streaming.failures];
    }""")
    assert status == [0, False, 0] and not page_errors, (status, page_errors)


def boat_checkpoint(page):
    open_map(page)
    enter_walk(page)
    assert page.evaluate("__outing.state.money") == 600
    point = page.evaluate("""() => __outing.state.vessels.find(v=>v.kind==='catamaran').board""")
    place(page, point)
    page.wait_for_function("__outing.prompt()?.id==='catamaran'")
    touch_or_press(page)
    page.wait_for_function("__outing.state.mode==='sail' && __outing.state.money===510")
    saved = wait_record(page, money=510)
    page.locator("#menu").click()
    expect(page.locator("#walk")).to_be_visible()
    page.reload(wait_until="domcontentloaded")
    page.wait_for_function("window.__stats?.streaming && window.__outing", timeout=90000)
    enter_walk(page)
    assert page.evaluate("""() => __outing.state.money===510 && __outing.state.mode==='sail' &&
      __outing.state.vehicle?.kind==='catamaran'""")
    page.screenshot(path=str(OUT / "restored-catamaran.png"))
    assert wait_record(page, money=510)["revision"] >= saved["revision"]
    return saved["revision"]


def gear_checkpoint(page):
    open_map(page, "skating")
    page.wait_for_function("__game.mode==='walk'")
    assert club_state(page)["money"] == 510
    buy_and_equip(page)
    saved = wait_record(page, money=150, owned=True, equipped=True)
    page.screenshot(path=str(OUT / "owned-skates.png"))
    open_map(page)
    enter_walk(page)
    assert club_state(page) == dict(money=150, mode="walk", owned=True, equipped=True, cleared=False, cone=0)
    open_map(page, "skating")
    page.wait_for_function("__game.mode==='walk'")
    assert club_state(page) == dict(money=150, mode="walk", owned=True, equipped=True, cleared=False, cone=0)
    assert wait_record(page, money=150, owned=True, equipped=True)["revision"] >= saved["revision"]
    return saved["revision"]


def skate_during_track_check(page, *, touch=False):
    def activate(selector):
        button = page.locator(selector)
        (button.tap if touch else button.click)()

    open_map(page, "skating")
    open_club(page, touch=touch)
    activate("#clubBuySkates")
    wait_record(page, money=240, owned=True)
    activate("#clubErrand")
    continue_from_club(page, touch=touch)
    place(page, page.evaluate("ParkSkating.errand[0]"))
    page.wait_for_function("__outing.prompt()?.id==='skating-check'")
    touch_or_press(page, touch=touch)
    checking = wait_record(page, money=240, equipped=False, cone=1)
    assert checking["data"]["club"]["errand"]["active"]

    activate("#menu")
    activate('[data-menu-view="club"]')
    equip = page.locator("#clubEquip")
    expect(equip).to_be_enabled(timeout=4000)
    expect(equip).to_have_text("Надеть ролики и поехать")
    expect(page.locator("#clubGear")).to_contain_text("Отмеченные конусы сохранятся")
    activate("#clubEquip")
    page.wait_for_function("__game.mode==='walk' && __outing.club.onSkates()")
    riding = wait_record(page, money=240, owned=True, equipped=True, cone=1, after=checking["revision"])
    assert riding["data"]["club"]["errand"] == {"index": 1, "active": False, "cleared": False}

    open_map(page, "skating")
    page.wait_for_function("__game.mode==='walk' && __outing.club.onSkates()")
    open_club(page, touch=touch)
    expect(page.locator("#clubErrand")).to_have_text("Продолжить проверку")
    activate("#clubErrand")
    page.wait_for_function("""__game.mode==='walk' && !__outing.club.onSkates() &&
      __outing.club.errandTarget()?.point===ParkSkating.errand[1]""")
    open_club(page, touch=touch)
    expect(page.locator("#clubErrand")).to_have_text("Отложить проверку")
    activate("#clubErrand")
    expect(page.locator("#clubSlalom")).to_be_enabled()
    expect(page.locator("#clubErrand")).to_have_text("Продолжить проверку")
    return riding["revision"]


def conflicting_tabs(browser):
    context = browser.new_context(viewport={"width": 1200, "height": 760})
    stale = context.new_page()
    open_map(stale, "skating")
    page_state = club_state(stale)
    assert page_state["money"] == 600 and not page_state["owned"]
    open_club(stale)
    stale.locator("#clubErrand").click()
    continue_from_club(stale)

    for index, point in enumerate(stale.evaluate("ParkSkating.errand"), start=1):
        place(stale, point)
        stale.wait_for_function("__outing.prompt()?.id==='skating-check'")
        touch_or_press(stale)
        stale.wait_for_function("index=>__outing.club.state.errand.index===index", arg=index)
    previous = wait_record(stale, money=600, owned=False, cone=3)
    place(stale, stale.evaluate("ParkSkating.station"))
    stale.wait_for_function("__outing.prompt()?.id==='skating-return'")
    stale.locator("#menu").click()
    prepared = wait_record(stale, money=600, owned=False, cone=3, after=previous["revision"])

    current = context.new_page()
    open_map(current, "skating")
    assert club_state(current)["cone"] == 3
    # Club equipment can be purchased from the normal menu at the station
    # while the field-check action itself is ready on the other tab.
    current.locator("#menu").click()
    current.locator('[data-menu-view="club"]').click()
    expect(current.locator("#clubBuySkates")).to_be_enabled()
    current.locator("#clubBuySkates").click()
    owner = wait_record(current, money=240, owned=True, after=prepared["revision"])

    stale.bring_to_front()
    enter_walk(stale)
    stale.wait_for_function("__outing.prompt()?.id==='skating-return'")
    assert club_state(stale)["money"]==600 and not club_state(stale)["owned"]
    touch_or_press(stale)
    # A rejected stale write returns to the saved menu. The committed charge
    # must still be there when the user chooses to continue.
    stale.wait_for_function("__game.mode==='menu'", timeout=10000)
    row = wait_record(stale, money=240, owned=True, cleared=False, after=prepared["revision"])
    assert row["revision"] >= owner["revision"], (owner, row)
    enter_walk(stale)
    assert club_state(stale)["money"] == 240 and club_state(stale)["owned"]
    open_map(stale)
    enter_walk(stale)
    assert club_state(stale)["money"] == 240 and club_state(stale)["owned"]
    context.close()
    return {"prepared":prepared["revision"],"purchase":owner["revision"],"final":row["revision"],
            "money":row["data"]["money"]}


def touch_checkpoint(browser):
    context = browser.new_context(viewport={"width":390,"height":844}, has_touch=True, is_mobile=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    open_map(page, "skating")
    buy_and_equip(page, touch=True)
    saved = wait_record(page, money=240, owned=True, equipped=True)
    open_map(page)
    enter_walk(page, touch=True)
    assert club_state(page)["equipped"] and club_state(page)["money"] == 240
    expect(page.locator('#pad [data-k="up"]')).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.screenshot(path=str(OUT / "touch-restored.png"))
    check_no_errors(page, errors)
    context.close()
    return saved["revision"]


def retry_after_conflict(browser):
    context = browser.new_context()
    stale = context.new_page()
    open_map(stale)
    enter_walk(stale)
    stale.locator("#menu").click()
    wait_record(stale, money=600)

    buyer = context.new_page()
    open_map(buyer)
    enter_walk(buyer)
    place(buyer, buyer.evaluate("__outing.state.vessels.find(v=>v.kind==='catamaran').board"))
    buyer.wait_for_function("__outing.prompt()?.id==='catamaran'")
    touch_or_press(buyer)
    buyer.wait_for_function("__outing.state.mode==='sail'")
    buyer.locator("#menu").click()
    wait_record(buyer, money=510)
    buyer.close()

    stale.bring_to_front()
    stale.locator("#saveWalk").click()
    expect(stale.locator("#walkSaveStatus")).to_contain_text("другой вкладке")
    enter_walk(stale)
    stale.locator("#menu").click()
    previous = wait_record(stale, money=510)
    stale.locator("#saveWalk").click()
    retried = wait_record(stale, money=510, after=previous["revision"])
    assert retried["data"]["mode"] == "sail"
    fresh = context.new_page()
    open_map(fresh)
    enter_walk(fresh)
    assert fresh.evaluate("""() => __outing.state.money===510 && __outing.state.mode==='sail' &&
      __outing.state.vehicle?.kind==='catamaran'""")
    context.close()
    return retried["revision"]


def check_storage_gate(page):
    # The ordinary trip remains available, while the journal explains why a
    # paid purchase cannot be kept across a reload.
    open_map(page, "skating")
    open_club(page)
    expect(page.locator("#clubBuySkates")).to_be_disabled()
    page.locator('[data-menu-view="home"]').click()
    expect(page.locator("#walkSaveStatus")).to_contain_text("Сохранение на устройстве недоступно")
    assert club_state(page)["money"] == 600 and not club_state(page)["owned"]


def unavailable_checkpoint(browser):
    context = browser.new_context()
    page = context.new_page()
    page.add_init_script("""Object.defineProperty(window,'indexedDB',{get(){
      throw new DOMException('Storage unavailable in this context','SecurityError');
    }});""")
    check_storage_gate(page)
    page.screenshot(path=str(OUT / "unavailable-storage.png"))
    page.close()
    observer = context.new_page()
    open_map(observer)
    assert read_record(observer) is None
    context.close()
    return "purchase-disabled-no-record"


def future_version_checkpoint(browser):
    context = browser.new_context()
    page = context.new_page()
    page.route("**/walk-fixture", lambda route:route.fulfill(body="<title>Fixture</title>", content_type="text/html"))
    page.goto(BASE + "/walk-fixture")
    future = {"version":999,"revision":7,"savedAt":100000,
              "data":{"money":101,"club":{"owned":True},"untouched":"future-format"}}
    page.evaluate("""row => new Promise((resolve,reject)=>{
      const request=indexedDB.open('solnechny-park-walk',1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('walk');
        request.result.createObjectStore('photos',{keyPath:'id'});
      };
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result, tx=db.transaction('walk','readwrite');
        tx.objectStore('walk').put(row,'current');
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>{db.close();reject(tx.error);};
      };
    })""", future)
    check_storage_gate(page)
    assert read_record(page) == future
    context.close()
    return "purchase-disabled-future-record-untouched"


def aborted_purchase_checkpoint(browser):
    context = browser.new_context()
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    open_map(page, "skating")
    open_club(page)
    before = wait_record(page, money=600, owned=False)
    page.evaluate("""() => {
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(data,key){
        const request=put.call(this,data,key);
        if(this.name==='walk'&&this.transaction.db.name==='solnechny-park-walk'&&key==='current'){
          IDBObjectStore.prototype.put=put;
          this.transaction.abort();
          window.abortedPurchase=true;
        }
        return request;
      };
    }""")
    page.locator("#clubBuySkates").click()
    page.wait_for_function("window.abortedPurchase===true")
    status=page.locator("#walkSaveStatus")
    expect(status).to_be_visible(timeout=10000)
    expect(status).to_contain_text("Не удалось сохранить", timeout=10000)
    assert read_record(page) == before
    page.screenshot(path=str(OUT / "purchase-rolled-back.png"))
    enter_walk(page)
    assert club_state(page)["money"] == 600 and not club_state(page)["owned"]
    open_club(page)
    expect(page.locator("#clubBuySkates")).to_be_disabled()
    expect(page.locator("#clubSaveStatus")).to_contain_text("Не удалось сохранить")
    page.locator('[data-menu-view="home"]').click()
    page.locator("#saveWalk").click()
    wait_record(page, money=600, owned=False, after=before["revision"])
    page.locator('[data-menu-view="club"]').click()
    expect(page.locator("#clubBuySkates")).to_be_enabled()
    open_map(page)
    enter_walk(page)
    assert club_state(page)["money"] == 600 and not club_state(page)["owned"]
    check_no_errors(page, errors)
    context.close()
    return "rolled-back-purchase-manual-save-recovered"

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width":1280,"height":800})
        page_errors = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        boat = boat_checkpoint(page)
        print("Paid catamaran restored", flush=True)
        gear = gear_checkpoint(page)
        check_no_errors(page,page_errors)
        print("Skates persisted after reload and fast travel", flush=True)
        page.close()

        page = browser.new_page(viewport={"width":1280,"height":800})
        page_errors = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        deferred_check = skate_during_track_check(page)
        check_no_errors(page, page_errors)
        print("Skating from a paused check kept the marked cone", flush=True)
        page.close()

        conflict = conflicting_tabs(browser)
        print("Stale field-check award did not roll back the charge", flush=True)
        retried = retry_after_conflict(browser)
        print("Manual save after a tab conflict kept the paid catamaran", flush=True)
        touch = touch_checkpoint(browser)
        unavailable = unavailable_checkpoint(browser)
        future = future_version_checkpoint(browser)
        aborted = aborted_purchase_checkpoint(browser)
        browser.close()
    evidence = {"catamaranRevision":boat,"gearRevision":gear,"deferredCheckRevision":deferred_check,
                "conflict":conflict,"postConflictRetry":retried,"touchRevision":touch,
                "unavailableStorage":unavailable,"futureStorage":future,"abortedPurchase":aborted}
    (OUT / "validation.json").write_text(json.dumps(evidence,indent=2) + "\n")
    print(json.dumps(evidence),OUT,flush=True)


if __name__ == "__main__":
    main()
