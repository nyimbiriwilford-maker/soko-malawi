python3 - <<'EOF' && npm run build
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
new='''  if (loading) {
    return (
      <div className="sp-root">
        <style>{css}</style>
        <style>{`
          @keyframes sp-sk-wave { to { transform: translateX(100%); } }
          .sk { position: relative; overflow: hidden; background: #E6ECE8; border-radius: 8px; }
          .sk::after { content: ''; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.7), transparent); animation: sp-sk-wave 1.4s infinite; }
          .sk-wrap { max-width: 1180px; margin: 0 auto; padding: 12px 10px 90px; box-sizing: border-box; }
          .sk-cover { height: 150px; border-radius: 16px 16px 0 0; }
          .sk-head { background: #fff; border: 1px solid #E3E9E5; border-top: 0; border-radius: 0 0 16px 16px; padding: 0 14px 14px; display: flex; flex-direction: column; gap: 10px; }
          .sk-logo { width: 84px; height: 84px; border-radius: 18px; margin-top: -36px; border: 4px solid #fff; z-index: 1; }
          .sk-actions { display: flex; gap: 8px; }
          .sk-actions .sk { height: 42px; flex: 1; border-radius: 10px; }
          .sk-tabs { display: flex; gap: 28px; margin-top: 12px; padding: 14px 16px; background: #fff; border: 1px solid #E3E9E5; border-radius: 12px; }
          .sk-tools { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
          .sk-tools .sk { height: 42px; flex: 1 1 40%; }
          .sk-tools .sk:first-child { flex-basis: 100%; }
          .sk-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
          .sk-card { background: #fff; border: 1px solid #E3E9E5; border-radius: 14px; overflow: hidden; padding-bottom: 12px; }
          .sk-card .sk { margin: 10px 10px 0; height: 12px; }
          .sk-card .sk:first-child { margin: 0; height: auto; aspect-ratio: 1; border-radius: 0; }
          @media (min-width: 901px) {
            .sk-wrap { padding: 12px 20px 32px; }
            .sk-cover { height: clamp(210px, 22vw, 280px); }
            .sk-head { position: relative; min-height: 108px; padding: 18px 22px 18px 196px; flex-direction: row; align-items: center; justify-content: space-between; }
            .sk-logo { position: absolute; left: 22px; top: -52px; margin: 0; width: 148px; height: 148px; border-radius: 22px; }
            .sk-actions .sk { width: 120px; flex: none; }
            .sk-tools { flex-wrap: nowrap; }
            .sk-tools .sk { flex: 0 0 180px; }
            .sk-tools .sk:first-child { flex: 1; }
            .sk-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
          }
          @media (min-width: 1100px) { .sk-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
          @media (prefers-reduced-motion: reduce) { .sk::after { animation: none; } }
        `}</style>

        <SokoNav
          user={currentUser}
          notifCount={notifCount}
          search={navSearch}
          setSearch={setNavSearch}
          navigate={navigate}
          activePillar="shops"
          ctaLabel="Sell Now"
          onCta={() => navigate('/post')}
        />

        <div className="sk-wrap" role="status" aria-busy="true" aria-label="Loading shop">
          <div className="sk sk-cover" />
          <div className="sk-head">
            <div className="sk sk-logo" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
              <div className="sk" style={{ width: '55%', maxWidth: 260, height: 24 }} />
              <div className="sk" style={{ width: '80%', maxWidth: 340, height: 12 }} />
              <div className="sk" style={{ width: '65%', maxWidth: 280, height: 12 }} />
            </div>
            <div className="sk-actions"><div className="sk" /><div className="sk" /></div>
          </div>
          <div className="sk-tabs">
            {[62, 46, 76].map(w => <div key={w} className="sk" style={{ width: w, height: 14 }} />)}
          </div>
          <div className="sk-tools"><div className="sk" /><div className="sk" /><div className="sk" /></div>
          <div className="sk-grid">
            {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
              <div key={i} className="sk-card">
                <div className="sk" />
                <div className="sk" style={{ width: '70%' }} />
                <div className="sk" style={{ width: '45%', height: 16 }} />
                <div className="sk" style={{ width: '60%' }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

'''
if 'sp-sk-wave' in s: print('already done')
else:
    a=s.index('  if (loading) {'); b=s.index('if (!shop) {', a)
    assert 'Skeleton cover' in s[a:b]
    if '\r\n' in s: new=new.replace('\n','\r\n')
    s=s[:a]+new+s[b:]
    s=s.replace('.sp-img-ph { color: #9AA69F; }','.sp-img-ph { color: #9AA69F; } @media (min-width: 901px) { .sp-root .sp-skel-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; } } @media (min-width: 1100px) { .sp-root .sp-skel-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }',1)
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
