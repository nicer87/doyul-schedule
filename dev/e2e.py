import json, time, urllib.request, os, sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8787'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots'); os.makedirs(OUT, exist_ok=True)
code = urllib.request.urlopen(BASE + '/__code').read().decode()
ctl = lambda q: urllib.request.urlopen(BASE + '/__ctl?' + q).read()
sheet = lambda: json.loads(urllib.request.urlopen(BASE + '/__sheet').read())
checks, errors = [], []
def ok(c, m):
    checks.append(m)
    if not c: print('FAIL:', m); raise SystemExit(1)

def page_for(b, name):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    p = ctx.new_page()
    p.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
    p.on('console', lambda m: m.type == 'error' and 'jsdelivr' not in m.text and 'ERR_' not in m.text and errors.append(f'{name}: {m.text}'))
    return ctx, p

def shot(p, n): p.wait_for_timeout(350); p.screenshot(path=f'{OUT}/{n}.png')
def toast(p):
    p.wait_for_selector('.toast', timeout=6000); return p.locator('.toast').inner_text()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    # ---- 아빠: 초대 링크로 들어옴
    c1, dad = page_for(b, 'dad')
    dad.goto(BASE + '/#join=' + code.lower())
    dad.wait_for_selector('.gate')
    ok(dad.locator('.gate input.code').input_value().upper() == code, 'join link prefills code')
    shot(dad, '01-gate')
    dad.locator('.gate input').nth(1).fill('아빠')
    dad.locator('.gate button[type=submit]').click()
    dad.wait_for_selector('.gate', state='detached', timeout=8000)
    ok('#join' not in dad.url, 'hash cleared from url')
    dad.wait_for_function("document.querySelector('#sync').innerText.includes('공유 중')")
    ok(not dad.locator('#addBtn').is_disabled(), 'add enabled after join')

    # ---- 일정 추가 (학원)
    dad.locator('#addBtn').click()
    dad.locator('.sh input[type=text]').nth(0).fill('탑클래스 수학학원')
    dad.locator('.sh input[type=text]').nth(1).fill('수학')
    for d in ['월', '수', '금']: dad.locator('.days button', has_text=d).click()
    dad.locator('.sh input[type=time]').nth(0).fill('16:00'); dad.locator('.sh input[type=time]').nth(1).fill('17:30')
    dad.evaluate("""()=>{const i=[...document.querySelectorAll('.sh input')].find(x=>x.placeholder.includes('네이버지도'));
      const dt=new DataTransfer();dt.setData('text/plain','[네이버 지도]\\n탑클래스수학학원\\n경기 용인시 수지구\\nhttps://naver.me/abc123');
      i.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));}""")
    ok(dad.locator('.locv b').inner_text() == '탑클래스수학학원', 'naver paste fills place name')
    dad.locator('.sh input[placeholder^="담당"]').fill('원장님')
    dad.locator('.sh input[type=tel]').press_sequentially('01012345678')
    ok(dad.locator('.sh input[type=tel]').input_value() == '010-1234-5678', 'phone auto hyphen')
    dad.locator('.sh input[inputmode=numeric][type=text]').press_sequentially('280000')
    dad.locator('.chips2 button', has_text='울산페이').click()
    dad.locator('.sh textarea').fill('교재 지참')
    shot(dad, '02-form')
    dad.locator('button[type=submit]').click()
    ok(toast(dad) == '일정을 추가했어요', 'save toast')
    rows = sheet(); ok(len(rows) == 2 and '월,수,금' in rows[1] and '280000' in rows[1] and '울산페이' in rows[1], 'row written to sheet')
    ok('아빠' in rows[1], 'updatedBy recorded')

    # 학교 일정
    dad.locator('#addBtn').click()
    dad.locator('.seg button', has_text='학교').click()
    dad.locator('.sh input[type=text]').nth(0).fill('정규수업')
    for d in ['월', '화', '수', '목', '금']: dad.locator('.days button', has_text=d).click()
    dad.locator('.sh input[type=time]').nth(0).fill('08:40'); dad.locator('.sh input[type=time]').nth(1).fill('14:30')
    dad.locator('.sh input[type=text]').nth(1).fill('햇빛초등학교')
    ok(not dad.locator('.won').is_visible(), 'fee hidden for school')
    dad.locator('button[type=submit]').click(); toast(dad)
    dad.wait_for_timeout(500)
    ok(dad.locator('.ev').count() == 8, 'grid shows 8 blocks (3+5)')
    shot(dad, '03-week')

    # ---- 엄마: 코드 직접 입력
    c2, mom = page_for(b, 'mom')
    mom.goto(BASE + '/')
    mom.wait_for_selector('.gate')
    mom.locator('.gate input.code').fill('WRONG1')
    mom.locator('.gate button[type=submit]').click()
    mom.wait_for_function("document.querySelector('.gate .err').innerText.length>0")
    ok('맞지 않아요' in mom.locator('.gate .err').inner_text(), 'wrong code rejected')
    mom.locator('.gate input.code').fill(code)
    mom.locator('.gate input').nth(1).fill('엄마')
    mom.locator('.gate button[type=submit]').click()
    mom.wait_for_selector('.gate', state='detached', timeout=8000)
    ok(mom.locator('.ev').count() == 8, 'mom sees dad items')

    # 엄마가 수정 → 아빠 화면에 반영
    mom.locator('.ev', has_text='탑클래스').first.click()
    mom.locator('.sh button', has_text='수정').click()
    mom.locator('.sh input[type=time]').nth(1).fill('18:00')
    mom.locator('button[type=submit]').click(); ok(toast(mom) == '수정했어요', 'mom edit')
    dad.evaluate('Store.refresh()'); dad.wait_for_timeout(600)
    dad.locator('.ev', has_text='탑클래스').first.click()
    ok('16:00 ~ 18:00' in dad.locator('.dl').inner_text(), 'dad sees mom edit')
    ok('엄마' in dad.locator('.sh').inner_text(), 'last editor shown')
    shot(dad, '04-detail')
    dad.locator('.sh button', has_text='닫기').click()

    # ---- 충돌: 아빠가 옛 내용으로 수정
    mom.locator('.ev', has_text='정규수업').first.click(); mom.locator('.sh button', has_text='수정').click()
    mom.locator('.sh textarea').fill('엄마 메모'); mom.locator('button[type=submit]').click(); toast(mom)
    dad.locator('.ev', has_text='정규수업').first.click(); dad.locator('.sh button', has_text='수정').click()
    dad.locator('.sh textarea').fill('아빠 메모'); dad.locator('button[type=submit]').click()
    ok('먼저' in toast(dad), 'conflict detected and reported')
    dad.wait_for_timeout(800)
    dad.locator('.tab', has_text='월').click()
    ok('엄마 메모' in dad.locator('#list').inner_text(), 'mom version kept after conflict')

    # ---- 오프라인 저장 → 연결되면 자동 전송
    ctl('offline=1')
    dad.locator('#addBtn').click()
    dad.locator('.seg button', has_text='기타').click()
    dad.locator('.sh input[type=text]').nth(0).fill('용인 태권도장')
    dad.locator('.days button', has_text='화').click()
    dad.locator('.sh input[type=time]').nth(0).fill('18:00'); dad.locator('.sh input[type=time]').nth(1).fill('19:00')
    dad.locator('button[type=submit]').click()
    ok('오프라인' in toast(dad), 'offline save queued')
    dad.wait_for_timeout(300)
    ok('저장 대기 1건' in dad.locator('#sync').inner_text(), 'pending count shown')
    ok(dad.locator('.ev', has_text='용인').count() == 1, 'offline item visible immediately')
    dad.reload(); dad.wait_for_selector('#grid .ev')
    ok(dad.locator('.ev', has_text='용인').count() == 1, 'queued item survives reload')
    shot(dad, '05-offline')
    ok(len(sheet()) == 3, 'not yet in sheet while offline')
    ctl('offline=0')
    dad.evaluate('Store.refresh()'); dad.wait_for_timeout(1200)
    ok(len(sheet()) == 4, 'queued item flushed to sheet')
    ok('저장 대기' not in dad.locator('#sync').inner_text(), 'pending cleared')

    # ---- 삭제
    dad.locator('.ev', has_text='용인').first.click(); dad.locator('.sh button', has_text='수정').click()
    dad.locator('.btn.dng').click(); dad.locator('.btn.dng').click()
    ok(toast(dad) == '삭제했어요', 'delete toast')
    ok(dad.locator('.ev', has_text='용인').count() == 0, 'deleted from grid')
    ok(any('Y' in r for r in sheet()[1:]), 'soft-deleted in sheet')

    # ---- 학원비 합산
    dad.locator('#sumBtn').click()
    ok('280,000원' in dad.locator('.sumtop').inner_text(), 'fee total')
    shot(dad, '06-sum'); dad.locator('.sh button', has_text='닫기').click()

    # ---- 기기 설정 / 초대 링크
    dad.locator('#setBtn').click()
    ok(('#join=' + code) in dad.locator('.sh input[readonly]').input_value(), 'invite link has code')
    ok(dad.locator('#ver').inner_text() == 'v1.0.0', 'version shown')
    dad.locator('.sh button', has_text='닫기').click()

    # ---- 서비스워커 / 새 버전 알림
    ok(dad.evaluate('navigator.serviceWorker.controller!==null'), 'service worker controls page')
    vj = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'version.json'); orig = open(vj).read()
    open(vj, 'w').write('{ "version": "1.0.1", "date": "2026-12-06", "notes": "테스트" }')
    try:
        dad.evaluate('PWA.check()'); dad.wait_for_selector('.upd', timeout=5000)
        ok('새 버전' in dad.locator('.upd').inner_text(), 'update banner')
        shot(dad, '07-update')
    finally:
        open(vj, 'w').write(orig)

    # ---- 가족 코드가 바뀌면 다시 입력 화면
    mom.evaluate("localStorage.setItem('dy.code', JSON.stringify('OLD999'))"); mom.evaluate('Store.refresh()')
    mom.wait_for_selector('.gate', timeout=5000)
    ok(True, 'code change sends user to gate')

    # dark mode look
    c3 = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme='dark', device_scale_factor=2)
    dk = c3.new_page(); dk.goto(BASE + '/#join=' + code); dk.locator('.gate button[type=submit]').click()
    dk.wait_for_selector('.gate', state='detached'); dk.wait_for_timeout(500); dk.screenshot(path=f'{OUT}/08-dark.png')
    b.close()

print(json.dumps({'passed': len(checks), 'errors': errors}, ensure_ascii=False, indent=1))
