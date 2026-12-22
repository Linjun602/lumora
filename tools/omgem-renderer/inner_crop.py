# Finds where Blender put the corner of the cropped inner pictures: inner_crop.py <dir>  (in the omgem-render image)
import subprocess, sys, numpy as np
d = sys.argv[1]
def rd(n):
    w, h = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f'{d}/{n}.png']).decode().strip().split(','))
    return np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', f'{d}/{n}.png', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), np.uint8).reshape(h, w, 3).astype(np.float32)
for k, full, part in ((1, '0870', '2000'), (2, '1020', '1021')):
    a, b = rd(full), rd(part); H, W = a.shape[:2]; h, w = b.shape[:2]
    m = open(f'{d}/mask-{k}.pgm', 'rb').read()[-W * H:]; m = np.frombuffer(m, np.uint8).reshape(H, W); ys, xs = np.nonzero(m); best = None
    X0, Y0 = int(xs.min()) - (w - (int(np.ptp(xs)) + 1)) // 2, int(ys.min()) - (h - (int(np.ptp(ys)) + 1)) // 2
    for y in range(max(0, Y0 - 12), min(H - h, Y0 + 12) + 1):
        for x in range(max(0, X0 - 12), min(W - w, X0 + 12) + 1):
            e = float(np.abs(a[y:y + h:3, x:x + w:3] - b[::3, ::3]).mean())
            if best is None or e < best[0]: best = (e, x, y)
    print(k, best, (w, h)); open(f'{d}/crop-{k}.txt', 'w').write(f'{best[1]} {best[2]}\n')
