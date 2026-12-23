/* Google Ads receives only a verified opaque transaction ID and charged value. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const receiptKey = 'destinationBoardConversionReceipt:v1';
  const consentKey = 'destinationBoardCampaignConsent:v1';
  const lifetime = 180 * 24 * 60 * 60 * 1000;
  const endpoint = 'https://destination-board.onrender.com/api/public/subscription-receipt';
  const denied = {ad_storage:'denied',analytics_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'};
  const blocked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const incoming = new URLSearchParams(location.hash.slice(1));
  const click = ['gclid','wbraid','gbraid'].map(kind=>({kind,value:incoming.get(kind)||''})).find(x=>/^[A-Za-z0-9_-]{5,256}$/.test(x.value));
  const raw = incoming.get('receipt') || '';
  let token = /^[a-f0-9]{64}$/.test(raw) ? raw : '';
  let adClick = click || null;
  // Remove the private receipt, queries and referrer before any Google code runs.
  history.replaceState(null, '', '/destination-board/subscription-confirmed.html');
  try {
    if (token) sessionStorage.setItem(receiptKey, JSON.stringify({token,savedAt:Date.now()}));
    else {
      const saved = JSON.parse(sessionStorage.getItem(receiptKey) || 'null');
      if (saved && /^[a-f0-9]{64}$/.test(saved.token) && Date.now() >= saved.savedAt && Date.now()-saved.savedAt < 7*24*60*60*1000) {token=saved.token;if(saved.click && ['gclid','wbraid','gbraid'].includes(saved.click.kind) && /^[A-Za-z0-9_-]{5,256}$/.test(saved.click.value))adClick=saved.click;}
    }
  } catch (_) {}
  let choice = null, newest = null, verified = null, attempted = false, loaded = false, loading = false;
  for (const store of ['localStorage','sessionStorage']) {
    try {
      const saved = JSON.parse(window[store].getItem(consentKey)||'null');
      if (!saved || !['accepted','rejected'].includes(saved.value) || !Number.isFinite(saved.savedAt) || saved.savedAt>Date.now() || Date.now()-saved.savedAt>=lifetime) continue;
      if (!newest || saved.savedAt>newest.savedAt || (saved.savedAt===newest.savedAt && saved.value==='rejected')) newest=saved;
    } catch (_) {}
  }
  choice = blocked ? 'rejected' : newest?.value || null;
  window.dataLayer = window.dataLayer || [];
  function gtag(){window.dataLayer.push(arguments);}
  gtag('consent','default',denied);
  gtag('set','ads_data_redaction',true);
  function measuredLocation() {
    const url=new URL('https://destinationboard.co.uk/destination-board/subscription-confirmed.html');
    if(choice==='accepted' && adClick)url.searchParams.set(adClick.kind,adClick.value);
    return url.href;
  }
  function send() {
    if (!verified || choice!=='accepted' || blocked || attempted || !loaded) return;
    attempted=true;
    gtag('event','conversion',{send_to:'AW-18627844141/CI0RCILJ1skdEK2wubJF',
      value:Number(verified.value),currency:'GBP',transaction_id:verified.transactionId,
      page_location:measuredLocation(),page_referrer:''});
  }
  function measure() {
    if (!verified || choice!=='accepted' || blocked || loading || loaded) {send();return;}
    loading=true;
    if(adClick)try{const saved=JSON.parse(sessionStorage.getItem(receiptKey)||'null');if(saved?.token===token){saved.click=adClick;sessionStorage.setItem(receiptKey,JSON.stringify(saved));}}catch(_){}
    gtag('consent','update',{...denied,ad_storage:'granted',ad_user_data:'granted'});
    gtag('set','allow_ad_personalization_signals',false);
    gtag('js',new Date());
    gtag('config','AW-18627844141',{send_page_view:false,allow_enhanced_conversions:false,
      allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:measuredLocation(),page_referrer:''});
    const script=document.createElement('script');
    script.async=true;script.referrerPolicy='no-referrer';
    script.src='https://www.googletagmanager.com/gtag/js?id=AW-18627844141';
    script.onload=()=>{loaded=true;loading=false;send();};
    script.onerror=()=>{loading=false;};
    document.head.append(script);
  }
  function consent(value) {
    choice=blocked?'rejected':value;
    const saved=JSON.stringify({value:choice,savedAt:Date.now()});
    for(const store of ['localStorage','sessionStorage']) {
      try{window[store].setItem(consentKey,saved);}catch(_){try{window[store].removeItem(consentKey);}catch(_){}}
    }
    byId('measurement').hidden=true;
    if(choice==='accepted')measure();
    else {
      adClick=null;try{const saved=JSON.parse(sessionStorage.getItem(receiptKey)||'null');if(saved){delete saved.click;sessionStorage.setItem(receiptKey,JSON.stringify(saved));}}catch(_){}
      gtag('consent','update',denied);
      for(const pair of document.cookie.split(';')) {
        const name=pair.trim().split('=')[0];
        if(!/^_gc[la]/.test(name))continue;
        for(const domain of ['',location.hostname,'.'+location.hostname])document.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax'+(domain?'; Domain='+domain:'');
      }
      if(loaded||loading)location.reload();
    }
  }
  byId('accept').onclick=()=>consent('accepted');
  byId('reject').onclick=()=>consent('rejected');
  byId('settings').onclick=()=>{
    byId('measurement').hidden=false;
    byId('measurement-status').textContent=blocked?'Your browser requests no tracking. Google measurement is off.':'You can change your optional campaign cookie choice.';
    byId('accept').hidden=blocked;
  };
  async function verify() {
    if(!token)throw new Error('No receipt');
    const response=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({receipt:token})});
    const result=await response.json();
    if(!response.ok || result.verified!==true || !/^[a-f0-9]{32}$/.test(result.transactionId||'')
        || result.currency!=='GBP' || !['1.99','2.99','17.99','24.99'].includes(result.value))throw new Error('Payment not verified');
    verified=result;
    if (!blocked && result.measurementConsent==='rejected') choice='rejected';
    else if (!blocked && choice!=='rejected' && result.measurementConsent==='accepted') {
      choice='accepted';const saved=JSON.stringify({value:choice,savedAt:Date.now()});
      for(const store of ['localStorage','sessionStorage'])try{window[store].setItem(consentKey,saved);}catch(_){}
    }
    byId('heading').textContent='Subscription confirmed';
    byId('detail').textContent='Thank you — your PayPal payment is confirmed and Full Access is ready. Open your board to get started.';
    byId('confirmed-actions').hidden=false;
    byId('settings').hidden=false;
    byId('measurement').hidden=choice!==null;
    measure();
  }
  verify().catch(()=>{
    byId('heading').textContent='Check your subscription status';
    byId('detail').textContent='This link could not verify a new payment. Your account and boards are saved.';
    byId('retry-help').hidden=false;
  });
})();
