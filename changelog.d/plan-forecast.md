### Added

- **A forecast at plan approval.** Plan approval now shows a forecast of review rounds and elapsed build time, taken
  from earlier merged tasks of the same tier and step band (the whole tier when the band has fewer than 3). The
  forecast comes from the new `quorum-forecast TIER STEPS`. With fewer than 3 earlier tasks of the tier, nothing shows.
