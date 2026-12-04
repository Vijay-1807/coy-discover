'use client';
import {useEffect,useRef,useState} from 'react';

const paths={
  spark:'M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8L12 2z',
  home:'M3 10.5L12 3l9 7.5V21H3z M9 21v-7h6v7',
  heart:'M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 5.9l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8z',
  close:'M6 6l12 12M18 6L6 18',
  pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M12 10h.01',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3',
  arrow:'M5 12h14m-6-6l6 6-6 6',
};
function Icon({name,size=20}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;}
async function api(path, options) {
  const timeout=AbortSignal.timeout(8000);
  const signal=options?.signal?AbortSignal.any([options.signal,timeout]):timeout;
  const r=await fetch(path,{cache:'no-store',...options,signal});
  const data=await r.json().catch(()=>null);
  if(!r.ok||!data)throw new Error(data?.error||'Could not complete the request. Please retry.');
  return data;
}
export default function Discover(){
  const [tab,setTab]=useState('Discover');
  const [profiles,setProfiles]=useState(null),[matches,setMatches]=useState(null);
  const [error,setError]=useState(''),[retry,setRetry]=useState(0),[match,setMatch]=useState(null);
  const [busy,setBusy]=useState(false),[offset,setOffset]=useState(0),[dragging,setDragging]=useState(false),[flight,setFlight]=useState('');
  const pointer=useRef(null),locked=useRef(false),likeButton=useRef(null),dialog=useRef(null);
  const nav=useRef(null),focusAfterRender=useRef(null);
  const profile=profiles?.[0];
  useEffect(()=>{
    if(tab==='Home')return;
    const controller=new AbortController();
    const isFeed=tab==='Discover';
    api(isFeed?'/feed':'/matches',{signal:controller.signal}).then(data=>{
      if(controller.signal.aborted)return;
      if(isFeed)setProfiles(data.profiles);
      else setMatches(data.matches);
    }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[tab,retry]);
  useEffect(()=>{if(match&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[match]);
  useEffect(()=>{
    if(match||busy||!focusAfterRender.current)return;
    const target=focusAfterRender.current==='card'&&likeButton.current
      ? likeButton.current : nav.current?.querySelector('[aria-current="page"]');
    target?.focus();
    focusAfterRender.current=null;
  },[tab,match,busy,profiles]);
  function retryLoad(){
    if(locked.current)return;
    setError('');
    setRetry(value=>value+1);
  }
  function select(next){
    if(locked.current||next===tab)return;
    cancel();
    setError('');
    setProfiles(null);
    setMatches(null);
    setTab(next);
  }
  function closeMatch(next){
    dialog.current?.close();
    focusAfterRender.current=next?'nav':'card';
    setMatch(null);
    if(next)select(next);
  }
  async function swipe(direction){
    if(locked.current||!profile||match)return;
    locked.current=true;
    const focusedAction=document.activeElement?.classList.contains('action');
    cancel();
    setBusy(true);setError('');setFlight(direction);
    try{
      const request=api('/swipe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profileId:profile.id,direction})});
      const [result]=await Promise.all([request,new Promise(resolve=>setTimeout(resolve,180))]);
      if(focusedAction&&profiles.length===1)focusAfterRender.current='nav';
      setProfiles(prev=>prev.filter(p=>p.id!==profile.id));
      if(result.createdMatch)setMatch(result.match);
    }catch{
      setFlight('');
      try{
        const {profiles: fresh}=await api('/feed');
        if(focusedAction&&fresh.length===0)focusAfterRender.current='nav';
        setProfiles(fresh);
        setError(fresh.some(p=>p.id===profile.id)
          ? 'Could not save your swipe. Please try again.'
          : 'This card has already been processed. Check Matches for any new connections.');
      }catch{
        setProfiles(null);
        setError('Could not confirm your swipe. Reload the deck to continue.');
      }
    }
    finally{setFlight('');setOffset(0);setBusy(false);locked.current=false;}
  }
  useEffect(()=>{
    function onKey(e){
      const interactive=e.target.closest?.('button,input,textarea,select,a,[contenteditable]');
      if(tab!=='Discover'||match||e.altKey||e.metaKey||e.ctrlKey||e.repeat||(interactive&&!interactive.classList.contains('action')))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();swipe(e.key==='ArrowLeft'?'pass':'like');}
    }
    window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
  });
  function down(e){if(locked.current||pointer.current||e.button!==0||!e.isPrimary)return;pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);}
  function move(e){if(pointer.current?.id===e.pointerId)setOffset(Math.max(-250,Math.min(250,e.clientX-pointer.current.x)));}
  function up(e){const start=pointer.current;if(start?.id!==e.pointerId)return;pointer.current=null;setDragging(false);const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>=70&&Math.abs(dx)>Math.abs(dy))swipe(dx>0?'like':'pass');else setOffset(0);}
  function cancel(){pointer.current=null;setDragging(false);setOffset(0);}
  function cancelPointer(e){if(pointer.current?.id===e.pointerId)cancel();}
  const hint=flight|| (Math.abs(offset)>38?(offset>0?'like':'pass'):'');
  return <div className="shell">
    <header className="masthead"><div className="mastInner"><div className="brand"><span className="brandIcon"><Icon name="heart" size={19}/></span>coy<span className="brandDot">.</span></div><span className="demo"><span></span> DEMO</span></div></header>
    <main className={'content '+(tab==='Home'?'home':'')}>
      {tab==='Discover'&&<>
        <div className="intro"><div className="eyebrow"><Icon name="spark" size={14}/> THE DISCOVERY CLUB</div><h1>Discover<span>.</span></h1><p>Good people. A little serendipity.</p></div>
        {error&&<div className="notice" role="alert">{error} {!profiles&&<button onClick={retryLoad}>Retry</button>}</div>}
        {!profiles&&!error&&<div className="empty" role="status">Finding profiles…</div>}
        {profile&&<>
          <div className="stack">
            <article key={profile.id} className={'profile '+(dragging?'dragging ':'')+(flight?'flying '+flight:'')} style={{'--x':offset+'px','--tilt':offset/13+'deg'}} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer} aria-label={profile.name+', '+profile.age}>
              <div className="photo"><img src={profile.photo} alt="" draggable="false"/><div className="photoShade"></div>{hint&&<span aria-hidden="true" className={'stamp '+hint}>{hint==='like'?'LIKE':'PASS'}</span>}<div className="caption"><h2>{profile.name}<span>, {profile.age}</span></h2><div className="city"><Icon name="pin" size={15}/>{profile.city}</div></div></div>
              <div className="profileInfo"><p>{profile.bio}</p><div className="tags">{profile.interests.map(tag=><span key={tag}>{tag}</span>)}</div></div>
            </article>
          </div>
          <div className="actions" aria-busy={busy}><button className="action passButton" aria-disabled={busy} onClick={()=>swipe('pass')} aria-label="Pass"><Icon name="close" size={25}/><span>Pass</span></button><button ref={likeButton} className="action likeButton" aria-disabled={busy} onClick={()=>swipe('like')} aria-label="Like"><Icon name="heart" size={24}/><span>Like</span></button></div>
          <p className="helper">Swipe or tap to decide <span>·</span> <span aria-live="polite">{profiles.length} left</span></p>
        </>}
        {profiles?.length===0&&<div className="empty"><div className="emptyIcon"><Icon name="spark" size={25}/></div><h2>You're all caught up.</h2><p>You’ve seen everyone in this demo.</p><button onClick={()=>select('Matches')}>See your matches <Icon name="arrow" size={16}/></button></div>}
      </>}
      {tab==='Matches'&&<>
        <div className="intro"><div className="eyebrow"><Icon name="heart" size={14}/> THE FEELING IS MUTUAL</div><h1>Matches<span>.</span></h1><p>Here’s who you’ve connected with.</p></div>
        {error&&<div role="alert" className="notice">{error} <button onClick={retryLoad}>Retry</button></div>}
        {!matches&&!error&&<div className="empty" role="status">Finding matches…</div>}
        {matches?.length>0&&<ul className="matches">{matches.map(m=><li key={m.id}><img alt="" src={m.photo}/><div><strong>{m.name}, {m.age}</strong><span>{m.city}</span></div><Icon name="heart"/></li>)}</ul>}
        {matches?.length===0&&<div className="empty"><div className="emptyIcon"><Icon name="heart" size={25}/></div><h2>No matches yet.</h2><p>Only mutual likes appear here.</p><button onClick={()=>select('Discover')}>Back to Discover <Icon name="arrow" size={16}/></button></div>}
      </>}
    </main>
    {tab!=='Home'&&<div className="privacy"><Icon name="lock" size={13}/> Likes stay private until they’re mutual.</div>}
    <nav ref={nav} className="nav" aria-label="Main navigation"><div>{[['Home','home'],['Discover','spark'],['Matches','heart']].map(([label,icon])=><button key={label} aria-disabled={busy} aria-current={tab===label?'page':undefined} onClick={()=>select(label)}><span><Icon name={icon} size={19}/></span>{label}</button>)}</div></nav>
    {match&&<dialog ref={dialog} className="matchDialog" onCancel={e=>{e.preventDefault();closeMatch();}} aria-labelledby="match-title"><div className="matchArt"><img src={match.photo} alt=""/><span><Icon name="heart" size={25}/></span></div><div className="eyebrow">MUTUAL LIKE</div><h2 id="match-title">It’s a match!</h2><p>You and {match.name} liked each other.</p><button className="primary" onClick={()=>closeMatch('Matches')} autoFocus>View matches <Icon name="arrow" size={16}/></button><button className="quiet" onClick={()=>closeMatch()}>Keep discovering</button></dialog>}
  </div>;
}
