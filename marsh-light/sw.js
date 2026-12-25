self.CACHE_PREFIX = 'marsh-light-';
self.CACHE = 'marsh-light-v56';
self.SHELL = ['./', './index.html', './theme.css', './splash.js', './data.js', './light.js', './sky.js', './birds.js', './animals.js', './goals.js', './gear.js', './nests.js', './sightings.js', './birdid.js', './launches.js', './launches.json', './ebird.json', './news.json', './app.js', './ai.js', './game.js', './manifest.webmanifest', './icons/icon-192.png',
  '../config.js', '../base/base.css', '../base/splash.js', '../base/core.js', '../base/dock.js', '../base/dock.css', '../base/store.js', '../base/gmap.js', '../base/places.js', '../base/weather.js', '../base/share.js', '../base/wx.js', '../base/wx.css', '../base/rain.js', '../base/extras.css', '../base/cards.js', '../base/cards.css', '../base/news.js', '../base/cloud.js', '../base/intro.js', '../base/ai-tools.js', '../base/ai.js', '../base/ai.css', '../base/grid.css', '../base/kit.js', '../base/kit.css', './icons/icon-512.png'];
// The bird ID files (7 MB) have their own cache, filled by birdid.js, so an app update doesn't fetch them again.
self.KEEP = ['marsh-light-birdid-1'];
self.addEventListener('fetch', e => { if (new URL(e.request.url).pathname.includes('/marsh-light/birdid/')) e.stopImmediatePropagation(); });
importScripts('../base/sw-core.js');
