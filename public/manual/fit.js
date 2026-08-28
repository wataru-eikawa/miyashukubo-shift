/* ページからはみ出した中身を、そのページの中だけで自動的に少し縮める。
   これで内容を書き足しても「1ページ＝A4用紙1枚」が崩れない。 */
(function(){
  function fit(){
    document.querySelectorAll('.page').forEach(function(p){
      var box = p.querySelector(':scope > .fitbox');
      if(!box){
        box = document.createElement('div');
        box.className = 'fitbox';
        while(p.firstChild) box.appendChild(p.firstChild);
        p.appendChild(box);
      }
      box.style.transform = '';
      box.style.width = '';
      box.style.height = '';
      var avail = box.clientHeight;
      box.style.height = 'auto';
      var need = box.scrollHeight;
      box.style.height = '';
      if(need > avail + 1){
        var k = Math.max(0.72, (avail - 1) / need);
        box.style.transformOrigin = 'top left';
        box.style.transform = 'scale(' + k.toFixed(4) + ')';
        box.style.width  = (100 / k) + '%';
        box.style.height = (100 / k) + '%';
      }
    });
  }
  var style = document.createElement('style');
  style.textContent = '.page > .fitbox{display:flex;flex-direction:column;width:100%;height:100%}'
    + '.page > .fitbox > *{flex-shrink:0}';
  document.head.appendChild(style);
  if(document.readyState === 'complete') fit(); else window.addEventListener('load', fit);
  window.addEventListener('beforeprint', fit);
  window.addEventListener('resize', fit);
})();
