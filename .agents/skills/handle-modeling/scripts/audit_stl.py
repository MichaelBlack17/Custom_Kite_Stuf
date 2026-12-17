"""Проверка одной оболочки в бинарном STL. Только стандартная библиотека Python 3.10+."""
import argparse
import math
import struct
import sys
from pathlib import Path


def triangles(path):
    with path.open('rb') as f:
        header = f.read(84)
        if len(header) != 84:
            raise ValueError('нет заголовка STL')
        count, = struct.unpack_from('<I', header, 80)
        if not count or path.stat().st_size != 84 + 50 * count:
            raise ValueError('нужен непустой бинарный STL с точной длиной')
        for _ in range(count):
            values = struct.unpack('<12x9f2x', f.read(50))
            yield values[:3], values[3:6], values[6:]


def cross(a, b):
    x, y, z = a
    u, v, w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def audit(faces):
    # Для каждой ориентированной грани ABC дуга B→C входит в окрестность A.
    links = {}
    seen = set()
    volume6 = 0.
    smallest = math.inf
    for i, (a, b, c) in enumerate(faces, 1):
        if not all(map(math.isfinite, a+b+c)):
            raise ValueError(f'грань {i}, неконечная координата')
        u = tuple(x-y for x, y in zip(b, a))
        v = tuple(x-y for x, y in zip(c, a))
        n = cross(u, v)
        area2 = math.hypot(*n)
        if not area2:
            raise ValueError(f'грань {i}, нулевая площадь у {a}')
        key = frozenset((a, b, c))
        if key in seen:
            raise ValueError(f'грань {i}, дубликат у {a}')
        seen.add(key)
        volume6 += sum(p*q for p, q in zip(a, n))
        altitude = area2/max(math.hypot(*u), math.hypot(*v), math.dist(b,c))
        if altitude < smallest:
            smallest, where = altitude, i
        for p, q, r in [(a,b,c), (b,c,a), (c,a,b)]:
            link = links.setdefault(p, {})
            if q in link:
                raise ValueError(f'повтор направления ребра {p} → {q}')
            link[q] = r
    if not links:
        raise ValueError('нет граней')
    for p, link in links.items():
        if set(link.values()) != link.keys():
            raise ValueError(f'разрыв или неверный обход у {p}')
        start = next(iter(link))
        q, count = start, 0
        while True:
            q = link[q]
            count += 1
            if q == start:
                break
        if count != len(link):
            raise ValueError(f'несколько вееров граней у вершины {p}')
    stack = [next(iter(links))]
    reached = set(stack)
    while stack:
        for p in links[stack.pop()]:
            if p not in reached:
                reached.add(p)
                stack.append(p)
    if len(reached) != len(links):
        raise ValueError('несколько оболочек в одной детали')
    if volume6 <= 0:
        raise ValueError('неположительный ориентированный объём')
    chi = len(links) - len(seen)//2
    return len(seen), 1-chi//2, volume6/6, smallest, where


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', type=Path, nargs='+')
    failed = 0
    for path in parser.parse_args().paths:
        try:
            n, genus, volume, height, face = audit(triangles(path))
            print(f'{path.name} F={n} g={genus} V={volume:.3f} мм³ h_min={height:.6g} мм #{face}')
        except (ValueError, OSError, struct.error) as error:
            print(f'{path}: {error}', file=sys.stderr)
            failed = 1
    return failed


if __name__ == '__main__':
    sys.exit(main())
