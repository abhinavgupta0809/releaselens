(function () {
  var me = document.currentScript;
  var typed = new URLSearchParams(location.search);
  var defaults = { fullName: 'Ada Testperson', address: '1 Synthetic Way', phone: '555-0100', email: 'ada@example.test' };
  if (me.dataset.screen === 'review') {
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      for (var key in defaults) {
        var value = typed.get(key);
        if (value) n.nodeValue = n.nodeValue.split(defaults[key]).join(value);
      }
    }
  }
  parent.postMessage({ releaselens: 'screen', version: me.dataset.version, screen: me.dataset.screen }, '*');
})();
