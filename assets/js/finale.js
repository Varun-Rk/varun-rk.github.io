// The last scene: a silhouette in front of the Sun, the dive, a white-out, the credits and the contact card.
// Everything is a function of the final section's scroll progress, so it plays backwards too.
(() => {
  'use strict';
  const FROM = .04, SPAN = .9;
  const DIVE_MS = 5300, ROLL_MS = 12500, CARD_MS = 1500;
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const mix = (a, b, t) => a + (b - a) * t;
  const at = e => FROM + SPAN * e;

  window.VMFinale = {
    FROM, TO: at(1), BARS: at(.88), DIVE: at(.41), WHITE: at(.57), CARD: at(.86), ROLL: DIVE_MS, MS: DIVE_MS + ROLL_MS + CARD_MS,
    // The credits get more time than their share of the scroll.
    share: ms => ms < DIVE_MS ? ms / DIVE_MS * .58
      : ms < DIVE_MS + ROLL_MS ? .58 + (ms - DIVE_MS) / ROLL_MS * .28
      : .86 + (ms - DIVE_MS - ROLL_MS) / CARD_MS * .14,
    shot(p) {
      const e = clamp((p - FROM) / SPAN), drift = smooth(e / .44), dive = clamp((e - .45) / .16) ** 2;
      const white = smooth((e - .53) / .07) * (1 - smooth((e - .84) / .14));
      return {
        e, white, roll: clamp((e - .59) / .155), credits: 1 - smooth((e - .845) / .02), near: .32 * drift + .68 * smooth((e - .42) / .2),
        glare: smooth((e - .4) / .2) * (1 - smooth((e - .6) / .04)),
        ship: {
          visible: e < .62,
          size: .28 * mix(1, .82, drift) * (1 + .12 * smooth((e - .38) / .06)) * Math.exp(-3.4 * dive),
          y: mix(mix(.58, .55, drift), .48, smooth(dive * 1.4)),
          pitch: -.2 * smooth((e - .3) / .14), roll: .5 * Math.sin(Math.PI * clamp(e / .42)),
          boost: smooth((e - .39) / .05)
        },
        // Share of the orchestra: a swell into the dive, nothing in the white, then back under the card.
        music: e < .6 ? mix(.4, 1.15, smooth(e / .5)) : .6 * smooth((e - .6) / .06),
        silent: e > .585 && e < .615
      };
    }
  };
})();
