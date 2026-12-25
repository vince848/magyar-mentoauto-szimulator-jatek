"""Közös beállítások: terület, vetület, útosztályok."""
import math, numpy as np
BOX = (18.90, 47.335, 19.36, 47.63)              # letöltött terület (hossz, szélesség)
LON0, LAT0, SEA = 19.04655, 47.49985, 97.0       # Lánchíd, pesti hídfő; a Duna szintje
KX, KZ = 111320 * math.cos(math.radians(LAT0)) * 1.0011, 111195.0  # 1:1 méterarány
WORLD = dict(minX=-9920, maxX=22400, minZ=-13120, maxZ=17280)      # a játék világa (320 m-es csempék egész száma)
DEMZ = 13
def xz(lon, lat): return (np.asarray(lon) - LON0) * KX, -(np.asarray(lat) - LAT0) * KZ
def lonlat(x, z): return np.asarray(x) / KX + LON0, -np.asarray(z) / KZ + LAT0
def merc(lon, lat, z=DEMZ):
    n = 2 ** z; r = np.radians(lat); return (np.asarray(lon) + 180) / 360 * n, (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * n
def dem_tiles():
    x0, y1 = merc(BOX[0] - .01, BOX[1] - .01); x1, y0 = merc(BOX[2] + .01, BOX[3] + .01)
    return [(x, y) for x in range(int(x0), int(x1) + 1) for y in range(int(y0), int(y1) + 1)]
