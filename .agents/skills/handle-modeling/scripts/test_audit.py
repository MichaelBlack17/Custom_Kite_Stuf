import unittest
from audit_stl import audit

o, x, y, z = (0,0,0), (1,0,0), (0,1,0), (0,0,1)
tetra = [(o,y,x), (o,x,z), (o,z,y), (x,y,z)]


class Topology(unittest.TestCase):
    def test_closed(self):
        faces, genus, volume, *_ = audit(tetra)
        self.assertEqual((faces, genus), (4,0))
        self.assertAlmostEqual(volume, 1/6)

    def test_pinch(self):
        other = [tuple(tuple(-v for v in p) for p in reversed(f)) for f in tetra]
        with self.assertRaisesRegex(ValueError, 'несколько вееров'):
            audit(tetra + other)

    def test_invalid(self):
        for faces in [tetra[:-1], tetra+tetra, [(o,x,x)], [f[::-1] for f in tetra],
                      tetra + [tuple((a+2,b,c) for a,b,c in f) for f in tetra]]:
            with self.assertRaises(ValueError):
                audit(faces)


if __name__ == '__main__':
    unittest.main()
