import sys
import numpy as np
import soundfile as sf

for path in sys.argv[1:]:
    data, sr = sf.read(path)
    if data.ndim > 1:
        data = data.mean(axis=1)
    win = int(sr * 0.05)  # 50 ms windows
    rms = [
        np.sqrt(np.mean(data[i : i + win] ** 2))
        for i in range(0, len(data) - win, win)
    ]
    loud = np.mean(np.array(rms) > 0.35)
    print(f"{path}: peak RMS {max(rms):.2f}, {loud:.0%} of windows above 0.35")