"""Photo-based street facades for Kubanskaya 52 and 54."""

from dataclasses import replace

from shapely.geometry import Polygon
from shapely.ops import unary_union

from city_facades import BRICK, PLAIN_WALL_OFFSET, face, parts, wall_frame
from city_scenes import box_part
from city_streets import sign_panel


HOUSE_52, HOUSE_54 = 292163344, 1483263320
# The adjoining Stavropolskaya frontage also crosses the old park edge.
CITY_FRONTAGE = (HOUSE_52, HOUSE_54, 65337057)
BRICK_COLORS = {HOUSE_52: (169,98,77), HOUSE_54: (186,116,88)}
FRAME = (221,218,204)
BAND = (229,222,204)
CREAM = (191,165,130)
MULLION = (60,58,56)
GLASS = ((94,114,122),(116,133,132),(126,140,140),(74,95,105),(139,147,146))
PAIR_SIGNS = (
    dict(name="ТОЧКА ТЕСТА",crossStreet="",kind="shop"),
    dict(name="ПАТРИК & МАРИ",crossStreet="КУЛИНАРИЯ",kind="shop",ink="#f2bc49"),
)

# Edges follow the counterclockwise OSM footprints. The longest street wall
# is edge 0 on both addresses; the angled commercial corner is edge 1 on 54.
WINDOW, DOUBLE, BAY, OPEN, STAIR = "window","double","bay","open","stair"
WALLS = {
    HOUSE_52: {
        0: (DOUBLE,BAY,WINDOW,OPEN,DOUBLE,BAY,WINDOW,STAIR,WINDOW,BAY,DOUBLE,OPEN,WINDOW,BAY,DOUBLE),
        2: (WINDOW,OPEN,DOUBLE,STAIR,WINDOW),
        4: (WINDOW,DOUBLE,BAY,WINDOW,OPEN,STAIR,WINDOW,DOUBLE,BAY),
        5: (BAY,DOUBLE,WINDOW,OPEN,DOUBLE,STAIR,WINDOW,BAY,DOUBLE,WINDOW,OPEN),
        6: (DOUBLE,BAY,WINDOW,DOUBLE,BAY),
        7: (WINDOW,DOUBLE,BAY,WINDOW,OPEN,DOUBLE,STAIR,WINDOW,BAY,DOUBLE,OPEN,WINDOW,BAY,DOUBLE,WINDOW),
    },
    HOUSE_54: {
        0: (BAY,WINDOW,DOUBLE,WINDOW,BAY,DOUBLE,OPEN,STAIR,DOUBLE,BAY,WINDOW,DOUBLE,BAY,DOUBLE,WINDOW),
        1: (DOUBLE,WINDOW,BAY,STAIR,BAY,DOUBLE,OPEN),
        2: (BAY,DOUBLE,WINDOW,DOUBLE,OPEN,BAY,DOUBLE),
        3: (WINDOW,DOUBLE),
        4: (DOUBLE,STAIR,WINDOW,DOUBLE),
        5: (BAY,WINDOW,DOUBLE,BAY,WINDOW),
        6: (DOUBLE,BAY,WINDOW,DOUBLE,OPEN,STAIR,WINDOW,BAY,DOUBLE),
        7: (BAY,DOUBLE,WINDOW,OPEN,DOUBLE,STAIR,DOUBLE,WINDOW,BAY),
        8: (WINDOW,DOUBLE,BAY,STAIR,DOUBLE),
    },
}
PITCH = {WINDOW: 2.65, DOUBLE: 3.70, BAY: 3.90, OPEN: 3.20, STAIR: 2.75}


def street_paving(buildings, blocked):
    edges={HOUSE_52:(0,7),HOUSE_54:(0,1,2)}
    entries=[]
    for identity,_,footprint in buildings:
        if identity not in edges:
            continue
        ring=list(footprint.exterior.coords)
        depth=3.45 if identity==HOUSE_52 else 4.18
        for i in edges[identity]:
            length,_,at=wall_frame(ring[i],ring[i+1])
            entries.append(Polygon([at(u,0,d)[::2] for u,d in ((0,.0),(length,.0),(length,depth),(0,depth))]))
    pavement=unary_union(entries)
    obstacles=unary_union([shape for shape in blocked if shape.intersects(pavement)])
    yield from parts(pavement.difference(obstacles),"Polygon")


def style_pair(style, identity):
    wall=BRICK_COLORS[identity]
    return replace(style, material=BRICK, wall=wall, roof=(100,96,88), floors=19, height=58.6,
                   bay=3.12, pitched=False, bare=True)


def pane(mesh, at, left, right, low, high, depth, normal, glass, rails=FRAME, divisions=2):
    inset=.062
    face(mesh,at,left,right,low,low+inset,depth,normal,rails,1)
    face(mesh,at,left,right,high-inset,high,depth,normal,rails,1)
    span=(right-left)/divisions
    for i in range(divisions):
        x=left+i*span
        shade=(1,.88,1.08)[i%3]
        tone=tuple(round(c*shade) for c in glass)
        face(mesh,at,x,x+inset,low+inset,high-inset,depth,normal,rails,1)
        face(mesh,at,x+span-inset,x+span,low+inset,high-inset,depth,normal,rails,1)
        face(mesh,at,x+inset,x+span-inset,low+inset,high-inset,depth-.008,normal,tone,3)


def brick_panel(mesh, at, left, right, low, high, depth, normal, color):
    def uv(x,y):
        return (x/3.3,y/2.95)
    face(mesh,at,left,right,low,high,depth,normal,color,BRICK+PLAIN_WALL_OFFSET,
         (uv(right,low),uv(left,low),uv(left,high),uv(right,high)))


def bay(mesh, at, left, right, low, high, glass, color):
    edges=[at(left,0,.064),at(left+.37,0,.70),at(right-.37,0,.70),at(right,0,.064)]
    for a,b in zip(edges,edges[1:]):
        width,normal,facet=wall_frame(a[::2],b[::2])
        brick_panel(mesh,facet,0,width,low,high,0,normal,color)
        face(mesh,facet,0,width,low+.02,low+.19,.020,normal,BAND)
        pane(mesh,facet,.09,width-.09,low+1.00,high-.37,.029,normal,glass,divisions=3 if width>1.5 else 1)
    for y,normal in ((low,(0,-1,0)),(high,(0,1,0))):
        ring=[(p[0],y,p[2]) for p in edges]
        mesh.quad(ring if normal[1]>0 else ring[::-1],normal,BAND)


def open_balcony(mesh, at, normal, left, right, low, high, glass, closed_end):
    box_part(mesh,at,left,right,low-.12,low+.06,1.00,-.035,BAND)
    pane(mesh,at,left+.18,right-.18,low+.23,high-.27,.046,normal,glass,divisions=2)
    rail=(56,59,58)
    if closed_end:
        box_part(mesh,at,left,left+.66,low+.07,low+.96,1.00,.79,BAND)
        left+=.66
    face(mesh,at,left,right,low+.90,low+.96,1.005,normal,rail,2)
    face(mesh,at,left,right,low+.16,low+.21,1.005,normal,rail,2)
    for i in range(10):
        u=left+(right-left)*i/9
        face(mesh,at,u-.019,u+.019,low+.18,low+.93,1.005,normal,rail,2)
    for u in (left,right):
        box_part(mesh,at,u-.023,u+.023,low+.88,low+.94,1.0,.07,rail,2)


def condenser(mesh, at, u, low, normal):
    box_part(mesh,at,u-.29,u+.29,low,low+.43,.29,.085,(193,190,175),1)
    face(mesh,at,u-.246,u+.25,low+.055,low+.366,.294,normal,(105,106,98))
    for i in range(5):
        y=low+.086+i*.054
        face(mesh,at,u-.222,u+.229,y,y+.015,.298,normal,(178,178,165),2)


def upper_wall(mesh, identity, edge, at, normal, length, base, height):
    podium=3.76 if identity==HOUSE_52 else 4.12
    floor=(height-podium)/18
    columns=WALLS[identity].get(edge)
    if not columns:
        return
    stretch=(length-.56)/sum(PITCH[col] for col in columns)
    left=.28
    for i,column in enumerate(columns):
        width=PITCH[column]*stretch
        right=left+width
        middle=(left+right)/2
        for level in range(18):
            low=base+podium+floor*level
            high=low+floor
            glass=GLASS[(edge+2*i+3*level) % len(GLASS)]
            if identity==HOUSE_54 and edge in (0,1,2) and level==0:
                # The actual commercial mezzanine faces the intersection.
                continue
            if column==BAY:
                bay(mesh,at,left+.16,right-.16,low+.014,high-.02,glass,
                    CREAM if identity==HOUSE_52 else (202,180,152))
            elif column==OPEN:
                open_balcony(mesh,at,normal,left+.15,right-.15,low,high,glass,identity==HOUSE_52)
            elif column==STAIR:
                brick_panel(mesh,at,left+.16,right-.16,low,high,.026,normal,(207,201,187))
                pane(mesh,at,left+.29,right-.29,low+.22,high-.10,.054,normal,glass,divisions=3)
                face(mesh,at,left+.28,right-.28,low+1.33,low+1.39,.075,normal,FRAME)
            else:
                w=min(width-.29,2.1 if column==DOUBLE else 1.38)
                pane(mesh,at,middle-w/2,middle+w/2,low+.91,high-.43,.052,normal,glass,
                     divisions=3 if column==DOUBLE else 2)
                box_part(mesh,at,middle-w/2-.055,middle+w/2+.055,low+.86,low+.91,.12,.028,BAND)
                side=.48 if i%2 else -.48
                if width>=2.6 and (level+3*i+edge)%4==2:
                    u=middle+side*min(width-1.10,2.14)
                    if left+.31<u<right-.31:
                        condenser(mesh,at,u,low+.23,normal)
        left=right
    for level in range(19):
        y=base+podium+floor*level
        face(mesh,at,0,length,y-.115,y+.035,.067,normal,BAND)


def entrance_steps(mesh, at, center, grade, rise, color, rail, ramp):
    # Draw the curb-facing first riser at grade and align the landing with the door.
    for i in range(4):
        near=2.24-i*.26
        box_part(mesh,at,center-.98,center+.98,grade-.055,grade+rise*(i+1)/4,
                 near,near-.26,color,1)
    box_part(mesh,at,center-1.14,center+1.14,grade-.085,grade+rise,1.23,.12,color,1)
    for side in (-1,1):
        u=center+side*.96
        if ramp and side==1:
            continue
        for d,y in ((1.25,grade+rise),(1.72,grade+rise*.55),(2.18,grade+rise*.1)):
            box_part(mesh,at,u-.026,u+.026,y,y+.86,d+.024,d-.024,rail,2)
        def slope(s,h,d):
            return at(s,h+grade+rise*(2.22-d)/.97,d)
        box_part(mesh,slope,u-.031,u+.031,.835,.892,2.22,1.25,rail,2)
    if ramp:
        length=5.1
        start=center+.95
        def slope(s,h,d):
            return at(s,h+grade+rise*(1-(s-start)/length),d)
        box_part(mesh,slope,start,start+length,-.19,0,1.28,.19,color,1)
        for d in (.25,1.23):
            box_part(mesh,slope,start,start+length,.83,.88,d+.026,d-.026,rail,2)
            box_part(mesh,slope,start,start+length,.23,.27,d+.022,d-.022,rail,2)
            for i in range(6):
                u=start+length*i/5
                box_part(mesh,slope,u-.022,u+.022,0,.87,d+.022,d-.022,rail,2)


def storefront(mesh, at, normal, terrain, left, right, center, high, brick, rails, step_color,
               row=None, rows=0, ramp=False, stepped=True):
    grade=terrain.height(*at(center,0,1.48)[::2])
    rise=.62 if stepped else .13
    threshold=grade+rise
    head=max(threshold+2.17,high)
    brick_panel(mesh,at,left,right,grade-.15,head+.32,.049,normal,brick)
    glass=(73,100,111)
    pane(mesh,at,left+.13,right-.13,threshold+.12,head-.11,.118,normal,glass,rails,
         max(2,round((right-left)/1.34)))
    face(mesh,at,left+.15,right-.15,head-.48,head-.417,.141,normal,rails,2)
    pane(mesh,at,center-.58,center+.60,threshold+.03,min(head-.11,threshold+2.18),
         .162,normal,(69,86,91),rails,divisions=2)
    for u in (center-.19,center+.20):
        face(mesh,at,u-.022,u+.022,threshold+.80,threshold+1.12,.189,normal,(181,182,168),2)
    if stepped:
        entrance_steps(mesh,at,center,grade,rise,step_color,(193,194,184),ramp)
    else:
        box_part(mesh,at,center-.72,center+.72,grade-.04,threshold,.67,.13,step_color,1)
    box_part(mesh,at,left-.13,right+.13,head,head+.22,1.18,.06,BAND)
    if row is not None:
        sign_panel(mesh,at((left+right)/2,head+.24,1.15),normal[::2],right-left,.41,row,rows,
                   (44,54,67))


def street_base(mesh, identity, edge, at, normal, length, terrain, base, row, rows):
    if identity==HOUSE_52:
        if edge==0:
            for a,b in ((.09,.21),(.31,.44),(.59,.68),(.78,.93)):
                lo,hi=a*length,b*length
                storefront(mesh,at,normal,terrain,lo,hi,(lo+hi)/2,base+3.16,BRICK_COLORS[identity],
                           (170,168,158),(125,109,95),stepped=b-a>.10)
        if edge in (4,5,7):
            mid=length*.52
            storefront(mesh,at,normal,terrain,mid-1.46,mid+1.46,mid,base+2.85,BRICK_COLORS[identity],
                       (194,192,185),(122,109,98),stepped=True)
        return
    if edge in (0,1,2):
        fascia_low,fascia_high=base+3.90,base+7.13
        face(mesh,at,0,length,fascia_low-.32,fascia_high+.46,.17,normal,(117,124,122))
        pane(mesh,at,.085,length-.085,fascia_low,fascia_high,.21,normal,(105,129,141),MULLION,
             max(3,round(length/2.56)))
        for f in (0,.29,.64,1):
            y=fascia_low+(fascia_high-fascia_low)*f
            box_part(mesh,at,0,length,y-.036,y+.036,.31,.16,(59,60,61),2)
        y=base+3.56
        dark_tile=(109,70,62)
        if edge==0:
            for a,b in ((.02,.15),(.20,.36),(.43,.58),(.64,.79),(.83,.98)):
                lo,hi=a*length,b*length
                storefront(mesh,at,normal,terrain,lo,hi,lo+(hi-lo)*.49,y,BRICK_COLORS[identity],
                           MULLION,dark_tile,row if a==.43 else None,rows)
        else:
            for a,b in ((.05,.46),(.51,.94)):
                lo,hi=a*length,b*length
                center=lo+(hi-lo)*.31
                branded=edge==1 and a==.51
                storefront(mesh,at,normal,terrain,lo,hi,center,y,dark_tile,MULLION,dark_tile,
                           row+1 if branded else None,rows,ramp=branded)
    elif edge in (5,6,7):
        mid=length*.56
        storefront(mesh,at,normal,terrain,mid-1.48,mid+1.48,mid,base+2.94,BRICK_COLORS[identity],
                   MULLION,(126,111,98),stepped=True)


def bake_pair(mesh, identity, footprint, area, terrain, style, row, rows):
    center=footprint.representative_point()
    # Both footprints and their short projections are contained in one city tile.
    if not area.covers(center):
        return
    base=terrain.height(center.x,center.y)
    top=base+style.height
    ring=list(footprint.exterior.coords)
    for edge,(a,b) in enumerate(zip(ring,ring[1:])):
        length,normal,at=wall_frame(a,b)
        if length<1.6:
            continue
        upper_wall(mesh,identity,edge,at,normal,length,base,style.height)
        street_base(mesh,identity,edge,at,normal,length,terrain,base,row,rows)
        box_part(mesh,at,0,length,top-.12,top+.58,.18,-.16,(190,186,170))
    for a,b in ((ring[0],ring[1]),(ring[5],ring[6])):
        length,_,at=wall_frame(a,b)
        u=length*.46
        room=Polygon([at(x,0,z)[::2] for x,z in ((u-2.7,-2.5),(u+2.7,-2.5),(u+2.7,-6.5),(u-2.7,-6.5))])
        if footprint.covers(room):
            box_part(mesh,at,u-2.7,u+2.7,top-.09,top+1.72,-2.5,-6.5,(141,130,113),1)
            box_part(mesh,at,u-2.84,u+2.84,top+1.66,top+1.90,-2.41,-6.60,(172,168,153))
