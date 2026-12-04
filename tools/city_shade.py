"""Project city footprints onto the daylight terrain texture."""

import math

from PIL import Image, ImageFilter
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

from city_facades import parts, style_for

# The start of ParkAtmosphere.sampleEvening uses sun vector (-.45,.82,-.32).
SUN_X, SUN_Z = .45/.82, .32/.82


def sweep(footprint, dx, dz):
    shapes = [footprint, translate(footprint,dx,dz)]
    for ring in (footprint.exterior,*footprint.interiors):
        for (ax,az),(bx,bz) in zip(ring.coords,ring.coords[1:]):
            side = Polygon(((ax,az),(bx,bz),(bx+dx,bz+dz),(ax+dx,az+dz)))
            if side.area>1e-6:
                shapes.append(side)
    return unary_union(shapes)


class DaylightShade:
    def __init__(self, buildings, trees, terrain):
        shadows = []
        for identity,tags,footprint in buildings:
            height = style_for(identity,tags,footprint.area).height
            x,z = footprint.representative_point().coords[0]
            rise = terrain.height(x+height*SUN_X,z+height*SUN_Z)-terrain.height(x,z)
            reach = max(0,height-rise)
            shadows.append((215,sweep(footprint,reach*SUN_X,reach*SUN_Z)))
        for x,z,height,variety in trees:
            reach = height*.70
            center = Point(x+SUN_X*reach,z+SUN_Z*reach)
            spread = (.14,.33,.31)[variety-6] if variety>=6 else .29+variety*.015
            radius = height*spread
            shadows.append((146,center.buffer(radius*.77,quad_segs=5)))
            shadows.append((117,LineString(((x,z),center.coords[0])).buffer(.18)))
        self.shadows = sorted(shadows,key=lambda shape:shape[0])
        self.index = STRtree([geometry for _,geometry in self.shadows])

    def tile(self, x, z, size, paint):
        # Index projected footprints, so casters beyond a tile edge are included.
        border, samples = 3, 2
        area = box(x-border,z-border,x+size+border,z+size+border)
        side = (size+2*border)*samples
        raster = Image.new("L",(side,side))

        def pixels(ring):
            return [(math.floor((px-x+border)*samples),math.floor((pz-z+border)*samples))
                    for px,pz in ring.coords]

        for i in sorted(self.index.query(area,predicate="intersects")):
            opacity,geometry = self.shadows[i]
            for polygon in parts(geometry,"Polygon"):
                paint(raster,polygon,opacity,pixels)
        start = border*samples
        stop = start+size*samples
        return (raster.filter(ImageFilter.GaussianBlur(radius=1.15))
                .crop((start,start,stop,stop)).resize((size,size),Image.Resampling.BOX))
