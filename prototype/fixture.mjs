// Synthetic dimensions in mm. Positive Z points away from the deck.
export const sample = Object.freeze({
  spacing: 180, bore: 6.6, foot: [54, 34, 10], footX: 79,
  rootX: 68, rootZ: 5, supportR: 12,
  halfSpan: 55, axisZ: 88, gripR: 15, topZ: 100,
  slotLength: 48, slotHeight: 6, tolerance: 0.1, segments: 64,
})
// Inset T, viewed from +Z. Positive expansion enlarges the pocket.
export function letter(d) {
  return [[-7-d, 6+d],[-7-d, 2-d],[-2-d, 2-d],[-2-d,-6-d],
    [2+d,-6-d],[2+d,2-d],[7+d,2-d],[7+d,6+d]]
}
