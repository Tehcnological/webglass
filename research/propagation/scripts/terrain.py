"""Terrain for the sampled stations only: USGS 3DEP via the public 3DEPElevation ImageServer exportImage
endpoint, resampled to 30 arc-seconds (~0.9 km), int16 metres, one geographic box per station of
radius RADIUS_NM. Public domain (USGS). Files go to .cache/dem; their SHA-256 go to data/provenance_terrain.json.

Also: a minimal uncompressed-TIFF reader and bilinear sampling / profile extraction.
"""
import math, os, struct, sys, time, urllib.request
import numpy as np
from common import *

RADIUS_NM = 120.0
RES_DEG = 1 / 120.0  # 30 arc-seconds
DEM_DIR = os.path.join(CACHE, 'dem')
URL = ('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?'
       'bbox={x0},{y0},{x1},{y1}&bboxSR=4326&imageSR=4326&size={w},{h}&format=tiff&pixelType=S16'
       '&noData=-32768&interpolation=RSP_BilinearInterpolation&f=image')


def bbox(lat, lon):
    dlat = RADIUS_NM * NM / 111195.0
    dlon = dlat / math.cos(math.radians(lat))
    # snap to the grid so pixel centres are reproducible
    y0 = math.floor((lat - dlat) / RES_DEG) * RES_DEG
    y1 = math.ceil((lat + dlat) / RES_DEG) * RES_DEG
    x0 = math.floor((lon - dlon) / RES_DEG) * RES_DEG
    x1 = math.ceil((lon + dlon) / RES_DEG) * RES_DEG
    return x0, y0, x1, y1, int(round((x1 - x0) / RES_DEG)), int(round((y1 - y0) / RES_DEG))


def read_tiff(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'II*\x00', 'little-endian classic TIFF expected'
    off = struct.unpack_from('<I', b, 4)[0]
    n = struct.unpack_from('<H', b, off)[0]
    tags = {}
    for i in range(n):
        tag, typ, cnt, val = struct.unpack_from('<HHII', b, off + 2 + 12 * i)
        size = {3: 2, 4: 4}.get(typ, 0)
        if size and cnt * size <= 4:
            v = list(struct.unpack_from('<' + ('H' if typ == 3 else 'I') * cnt, b, off + 2 + 12 * i + 8))
        elif size:
            v = list(struct.unpack_from('<' + ('H' if typ == 3 else 'I') * cnt, b, val))
        else:
            v = [val]
        tags[tag] = v
    w, h, bps = tags[256][0], tags[257][0], tags[258][0]
    assert tags.get(259, [1])[0] == 1, 'uncompressed expected'
    assert bps == 16 and tags.get(339, [2])[0] == 2, 'int16 expected'
    if 273 in tags:  # strips
        buf = b''.join(b[o:o + c] for o, c in zip(tags[273], tags[279]))
        return np.frombuffer(buf, dtype='<i2', count=w * h).reshape(h, w)
    tw, tl = tags[322][0], tags[323][0]  # tiles
    nx = (w + tw - 1) // tw
    out = np.zeros(((h + tl - 1) // tl * tl, nx * tw), dtype='<i2')
    for k, (o, c) in enumerate(zip(tags[324], tags[325])):
        ti, tj = divmod(k, nx)
        out[ti * tl:(ti + 1) * tl, tj * tw:(tj + 1) * tw] = np.frombuffer(b, dtype='<i2', count=tw * tl, offset=o).reshape(tl, tw)
    return out[:h, :w]


def fetch(st):
    os.makedirs(DEM_DIR, exist_ok=True)
    path = os.path.join(DEM_DIR, st['id'] + '.tif')
    x0, y0, x1, y1, w, h = bbox(st['lat'], st['lon'])
    if not os.path.exists(path):
        url = URL.format(x0=x0, y0=y0, x1=x1, y1=y1, w=w, h=h)
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'research-prototype'})
                data = urllib.request.urlopen(req, timeout=180).read()
                if data[:4] != b'II*\x00':
                    raise IOError('not a tiff: ' + data[:200].decode('latin-1'))
                open(path, 'wb').write(data)
                break
            except Exception as e:  # retry transient server errors
                print('retry', st['id'], e)
                time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit('download failed ' + st['id'])
    return path, dict(id=st['id'], bbox=[x0, y0, x1, y1], size=[w, h], bytes=os.path.getsize(path), sha256=sha256(path),
                      url=URL.format(x0=x0, y0=y0, x1=x1, y1=y1, w=w, h=h))


class Dem:
    def __init__(self, st):
        x0, y0, x1, y1, w, h = bbox(st['lat'], st['lon'])
        z = read_tiff(os.path.join(DEM_DIR, st['id'] + '.tif')).astype(np.float64)
        z[(z <= -1000) | (z > 9000)] = 0.0  # nodata and fill values (ocean, outside coverage) -> sea level
        self.z, self.x0, self.y1, self.w, self.h = z, x0, y1, w, h

    def sample(self, lat, lon):
        """Bilinear elevation (m), arrays or scalars; pixel centres at x0+(j+.5)res, y1-(i+.5)res."""
        fx = (np.asarray(lon) - self.x0) / RES_DEG - 0.5
        fy = (self.y1 - np.asarray(lat)) / RES_DEG - 0.5
        fx = np.clip(fx, 0, self.w - 1.000001)
        fy = np.clip(fy, 0, self.h - 1.000001)
        j, i = np.floor(fx).astype(int), np.floor(fy).astype(int)
        tx, ty = fx - j, fy - i
        z = self.z
        return (z[i, j] * (1 - tx) * (1 - ty) + z[i, j + 1] * tx * (1 - ty) + z[i + 1, j] * (1 - tx) * ty
                + z[i + 1, j + 1] * tx * ty)

    def profile(self, lat0, lon0, az, d_m, step_m=500.0):
        """ITM pfl along the great circle from the station: [n, spacing, z0..zn]."""
        n = max(2, int(math.ceil(d_m / step_m)))
        s = np.linspace(0, d_m, n + 1)
        p1, l1, a = math.radians(lat0), math.radians(lon0), math.radians(az)
        dr = s / R_EARTH_M
        p2 = np.arcsin(np.sin(p1) * np.cos(dr) + np.cos(p1) * np.sin(dr) * np.cos(a))
        l2 = l1 + np.arctan2(np.sin(a) * np.sin(dr) * np.cos(p1), np.cos(dr) - np.sin(p1) * np.sin(p2))
        z = self.sample(np.degrees(p2), np.degrees(l2))
        return [float(n), float(d_m / n)] + [float(v) for v in z]

    def roughness(self, lat, lon, r_nm=10.0):
        """Interdecile range of elevation within r_nm (an ITM-style delta-h, metres)."""
        dlat = r_nm * NM / 111195.0
        ii = np.arange(self.h)
        jj = np.arange(self.w)
        lats = self.y1 - (ii + 0.5) * RES_DEG
        lons = self.x0 + (jj + 0.5) * RES_DEG
        LA, LO = np.meshgrid(lats, lons, indexing='ij')
        dx = (LO - lon) * math.cos(math.radians(lat))
        m = (LA - lat) ** 2 + dx ** 2 <= dlat ** 2
        v = self.z[m]
        return float(np.percentile(v, 90) - np.percentile(v, 10))


if __name__ == '__main__':
    sample = load_json('sample.json')['stations']
    prov = []
    for st in sample:
        path, p = fetch(st)
        prov.append(p)
        print(st['id'], p['size'], p['bytes'])
    save_json(dict(source='USGS 3DEP 3DEPElevation ImageServer exportImage, 30 arc-second, int16 m',
                   license='USGS: public domain', retrieved=time.strftime('%Y-%m-%d'), radius_nm=RADIUS_NM,
                   total_bytes=sum(p['bytes'] for p in prov), files=prov), 'provenance_terrain.json')
