// Chrome does not let MathJax's blob worker import an extension resource.
// Start in the extension itself and point SRE to its packaged locale maps.
self.maps = new URL("./mathjax/sre/mathmaps", self.location.href).href;
importScripts("./mathjax/sre/speech-worker.js");
