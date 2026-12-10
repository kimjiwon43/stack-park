/* 토스 미니앱: 뒤로가기/닫기 시 종료 확인 모달 */
(function () {
  document.body.classList.add('toss');
  const ov = document.createElement('div');
  ov.id = 'tossExit';
  ov.style.cssText = 'position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;background:rgba(40,30,40,.55);font-family:inherit';
  ov.innerHTML = '<div style="background:#fff8e6;border:4px solid #4a3b47;border-radius:24px;padding:26px 34px;text-align:center;max-width:80%;box-shadow:0 6px 0 #4a3b47"><div style="font:900 26px/1.3 sans-serif;color:#4a3b47;margin-bottom:6px">놀이공원를 종료할까요?</div><div style="font:700 17px/1.4 sans-serif;color:#7a6a74;margin-bottom:18px">진행 상황은 자동으로 저장돼요</div><button id="tossExitNo" style="font:900 20px sans-serif;padding:12px 26px;margin:0 8px;border:3px solid #4a3b47;border-radius:16px;background:#8fe3b3;color:#4a3b47">계속하기</button><button id="tossExitYes" style="font:900 20px sans-serif;padding:12px 26px;margin:0 8px;border:3px solid #4a3b47;border-radius:16px;background:#fff;color:#4a3b47">종료</button></div>';
  document.body.appendChild(ov);
  const hide = () => { ov.style.display = 'none'; };
  addEventListener('toss-exit-ask', () => {
    if (ov.style.display === 'flex') { hide(); return; }
    try { if (typeof G !== 'undefined' && G && !G.paused && typeof togglePause === 'function') togglePause(true); } catch (e) { }
    ov.style.display = 'flex';
  });
  ov.querySelector('#tossExitNo').onclick = hide;
  ov.querySelector('#tossExitYes').onclick = () => { try { if (typeof state !== 'undefined' && state.save && typeof persist === 'function') persist(); } catch (e) { } dispatchEvent(new Event('toss-exit-yes')); };
})();
