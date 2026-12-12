'use strict';

// Platforms are [center X, top Y, width]. Stars sit at [X, Y].
// Each sentry sweeps between [minimum X, maximum X] at the given height.
const LEVELS = [
    {
        name: 'Dusk Relay',
        palette: ['#1a143a', '#46305c', '#f9a2c6', '#ffd6aa'],
        spawn: [66, 468], gate: [887, 150],
        platforms: [[480, 468, 960], [235, 388, 136], [435, 304, 138], [640, 227, 144], [834, 150, 152]],
        stars: [[119, 441], [235, 358], [435, 274], [640, 197], [834, 120]],
        sentries: [], route: 'Climb the relay platforms to reach the gate.'
    },
    {
        name: 'Glass Ravine',
        palette: ['#0c2036', '#184a63', '#7fe9ed', '#b5fcdf'],
        spawn: [55, 468], gate: [899, 366],
        platforms: [[93, 468, 186], [284, 392, 142], [475, 425, 148], [669, 329, 138], [843, 366, 170]],
        stars: [[114, 441], [284, 363], [475, 396], [669, 300], [843, 337]],
        sentries: [[445, 539, 352, 2550]], route: 'Cross the gaps. Use S or ↓ to drop quickly past the sentry.'
    },
    {
        name: 'Crown of Night',
        palette: ['#161638', '#433269', '#b6a4ff', '#edccff'],
        spawn: [58, 468], gate: [155, 140],
        platforms: [[100, 468, 200], [332, 451, 174], [565, 423, 162], [824, 365, 174], [638, 282, 146], [431, 216, 144], [217, 140, 156]],
        stars: [[118, 441], [349, 422], [565, 394], [830, 336], [638, 253], [431, 187], [233, 111]],
        sentries: [[590, 685, 350, 2350], [385, 463, 149, 2800]], route: 'Climb to the right, then double back across the upper platforms.'
    }
];
