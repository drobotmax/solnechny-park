"""Fit the open ground-elevation crop to the park's existing height datum."""

import math
import re
import numpy as np
from shapely import distance, points
try:
    import rasterio
except ImportError:
    rasterio = None
from PIL import Image


STEP = 8
LAKE_DATUM = (-398, -262)
LAKE_LEVEL = -.5
SEAM_WIDTH = 112


def ease(t):
    p = np.clip(t, 0, 1)
    return p*p*(3-2*p)


def read_geotiff(path):
    if rasterio is not None:
        with rasterio.open(path) as src:
            if src.crs.to_epsg() != 4326:
                raise ValueError("City elevation must be in WGS84")
            ground = src.read(1, masked=True).astype(float)
            if np.any(ground.mask):
                raise ValueError("Fill voids in the city elevation crop before baking")
            ground = np.asarray(ground)*src.scales[0]+src.offsets[0]
            transform = ~src.transform
            return ground, lambda lon, lat: transform*(lon, lat)
    with Image.open(path) as im:
        tags = im.tag_v2
        sx, sy = tags[33550][:2]
        west, north = tags[33922][3], tags[33922][4]
        meta = tags.get(42112, "")
        scale_m = re.search(r'role="scale">([^<]+)<', meta)
        offset_m = re.search(r'role="offset">([^<]+)<', meta)
        scale = float(scale_m.group(1)) if scale_m else 1.0
        offset = float(offset_m.group(1)) if offset_m else 0.0
        nodata = float(tags[42113]) if 42113 in tags else None
        raw = np.asarray(im, dtype=float)
        if nodata is not None and np.any(raw == nodata):
            raise ValueError("Fill voids in the city elevation crop before baking")
        ground = raw * scale + offset
        return ground, lambda lon, lat: ((lon - west) / sx, (north - lat) / sy)


class Terrain:
    def __init__(self, path, projector, world, park, water, park_cut=None):
        x0, z0, x1, z1 = world.bounds
        self.x0, self.z0 = x0, z0
        cols, rows = round((x1-x0)/STEP)+1, round((z1-z0)/STEP)+1
        x, z = np.meshgrid(x0+STEP*np.arange(cols), z0+STEP*np.arange(rows))
        ground, to_pixel = read_geotiff(path)

        def measure(px,pz):
            col,row = to_pixel(projector.lon+px/projector.kx, projector.lat-pz/projector.kz)
            col,row = np.asarray(col)-.5,np.asarray(row)-.5
            i,j = np.floor(col).astype(int),np.floor(row).astype(int)
            if np.any(i<0) or np.any(j<0) or np.any(i+1>=ground.shape[1]) or np.any(j+1>=ground.shape[0]):
                raise ValueError("City elevation crop needs a margin around the entire pilot")
            u,v = col-i,row-j
            return (ground[j,i]*(1-u)+ground[j,i+1]*u)*(1-v)+(ground[j+1,i]*(1-u)+ground[j+1,i+1]*u)*v

        self.datum = float(measure(*LAKE_DATUM))-LAKE_LEVEL
        heights = np.maximum(LAKE_LEVEL+.14,measure(x,z)-self.datum)
        if not water.is_empty:
            shore = distance(points(x,z), water)
            mix = ease(shore/29)
            heights = (LAKE_LEVEL+.14)*(1-mix)+heights*mix
        def distance_to_rect(west,north,east,south):
            return np.hypot(np.maximum(0,np.maximum(west-x,x-east)),
                            np.maximum(0,np.maximum(north-z,z-south)))

        west,north,east,south = park.bounds
        if park_cut is None:
            from_park = distance_to_rect(west,north,east,south)
        else:
            cut_x,cut_z = park_cut
            from_park = np.minimum(distance_to_rect(cut_x,north,east,south),
                                   distance_to_rect(west,cut_z,cut_x,south))
        # A full vertex interval at park grade also covers cells cut by its non-grid-aligned edge.
        blend = ease((from_park-STEP)/(SEAM_WIDTH-STEP))
        self.grid = np.rint(100*heights*blend).astype("<i2")

    def height(self, x, z):
        col,row = (x-self.x0)/STEP,(z-self.z0)/STEP
        i = min(self.grid.shape[1]-2,max(0,int(col)))
        j = min(self.grid.shape[0]-2,max(0,int(row)))
        u,v = min(1,max(0,col-i)),min(1,max(0,row-j))
        a,b = (int(y) for y in self.grid[j,i:i+2])
        c,d = (int(y) for y in self.grid[j+1,i:i+2])
        if u+v<=1:
            return (a+u*(b-a)+v*(c-a))/100
        return (d+(1-u)*(c-d)+(1-v)*(b-d))/100

    def profile(self, start, end):
        """Sample a segment at every edge of the height field's triangles."""
        ax,az=(start[0]-self.x0)/STEP,(start[1]-self.z0)/STEP
        bx,bz=(end[0]-self.x0)/STEP,(end[1]-self.z0)/STEP
        cuts={0.,1.}
        for a,b in ((ax,bx),(az,bz),(ax+az,bx+bz)):
            low,high=sorted((a,b))
            for edge in range(math.floor(low)+1,math.ceil(high)):
                cuts.add(round((edge-a)/(b-a),10))
        dx,dz=end[0]-start[0],end[1]-start[1]
        return [(t,self.height(start[0]+t*dx,start[1]+t*dz)) for t in sorted(cuts)]
