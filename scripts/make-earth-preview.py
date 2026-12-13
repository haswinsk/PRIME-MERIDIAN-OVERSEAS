from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'public' / 'geo'
size = 760
axis = (np.arange(size) + .5 - size / 2) / (size * .423)
x, y = np.meshgrid(axis, -axis)
radius = np.hypot(x, y)
z = np.sqrt(np.clip(1 - radius**2, 0, 1))
lat, lon = np.radians((31, -30))
latitude = np.arcsin(np.clip(y*np.cos(lat)+z*np.sin(lat), -1, 1))
longitude = np.arctan2(x, z*np.cos(lat)-y*np.sin(lat)) + lon

def sample(file):
    image = np.array(Image.open(root / file).convert('RGB')) / 255.
    h, w = image.shape[:2]
    u = ((longitude / (2*np.pi) + .5) * w).astype(int) % w
    v = np.clip(((.5 - latitude / np.pi) * h).astype(int), 0, h-1)
    return image[v, u] ** 2.2

day = sample('earth-day-2048.webp')
night = sample('earth-night-2048.webp').max(axis=-1)
cloud = sample('earth-clouds.webp').max(axis=-1)
lit = np.clip(.26 + (.53*z + .29*x + .42*y), .085, 1)
linear = day * np.array([.52,.65,.91]) * lit[..., None] + np.array([.004,.008,.017])
linear += night[..., None]**.75 * np.array([.74,.43,.17]) * (.67-lit[..., None]*.43)
linear += cloud[..., None] * np.array([.10,.15,.21]) * lit[..., None]
linear += (1-z[..., None])**4 * np.array([.019,.053,.106])
linear = np.where((radius < 1)[..., None], linear, np.array([.024,.073,.146]))
alpha = np.where(radius < 1, 1, np.exp(-np.maximum(radius-1,0)*110)*.42)
pixels = np.dstack((np.clip(linear,0,1)**(1/2.2), alpha))
Image.fromarray(np.uint8(pixels*255), 'RGBA').save(root / 'earth-static.webp', quality=88, method=6)