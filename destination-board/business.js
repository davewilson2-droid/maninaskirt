(() => {
  const brands = {
    cafe: {name:'Platform Coffee',mark:'P',tagline:'COFFEE, COMPANY & CONNECTIONS',message:'A good coffee. A well-timed goodbye.',colour:'#315b45',text:'#ffffff',logo:'#ffffff',markColour:'#315b45',layout:'combined'},
    hotel: {name:'Station House',mark:'S',tagline:'A GOOD STAY. A SMOOTH JOURNEY.',message:'Your next adventure starts at reception.',colour:'#243f5e',text:'#ffffff',logo:'#e8dbbb',markColour:'#243f5e',layout:'classic'},
    workplace: {name:'Northside Works',mark:'N',tagline:'A PLACE TO DO GOOD WORK.',message:'Good work today. Have a great journey home.',colour:'#edc14e',text:'#182820',logo:'#182820',markColour:'#edc14e',layout:'combined'}
  };
  const departures = [
    {kind:'Train',stop:'rail',destination:'London Victoria',detail:'Balham station',due:8},
    {kind:'Tube',stop:'tube',destination:'Northbound',detail:'Northern line',due:5},
    {kind:'Tube',stop:'tube',destination:'Morden',detail:'Southbound',due:7},
    {kind:'Bus',stop:'busB',route:'155',destination:'Elephant &amp; Castle',detail:'Balham Station · Stop B',due:2},
    {kind:'Bus',stop:'busC',route:'155',destination:'St George’s Hospital',detail:'Balham Station · Stop C',due:9}
  ];
  const screen = document.getElementById('venue-screen');
  const board = document.getElementById('venue-board');
  const form = document.getElementById('touchscreen-form');
  const defaults = () => ({buttons:'both',defaultTravel:'walk',walkLabel:'Walking',cycleLabel:'Cycling',buffer:1,stops:{rail:{walk:4,cycle:2},tube:{walk:3,cycle:2},busB:{walk:1,cycle:1},busC:{walk:2,cycle:1}}});
  let config = defaults();
  let selected = 'cafe', travel = 'walk';
  const icon = kind => `<svg class="transport-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/destination-board/business-icons.svg#${kind.toLowerCase()}"/></svg>`;
  board.setAttribute('aria-live','polite');
  function renderBoard() {
    const classic = brands[selected].layout === 'classic';
    document.getElementById('travel-example').hidden = classic || config.buttons === 'none';
    document.getElementById('touchscreen-options').hidden = classic;
    document.querySelectorAll('[data-travel]').forEach(button => {
      button.hidden = config.buttons === 'none' || (config.buttons !== 'both' && button.dataset.travel !== config.buttons);
      button.setAttribute('aria-pressed',String(button.dataset.travel === travel));
    });
    document.querySelectorAll('[data-travel-label]').forEach(label => {
      label.textContent = config[label.dataset.travelLabel+'Label'];
    });
    document.getElementById('travel-calculation').textContent = `“Leave in” allows for the example journey time + a ${config.buffer}-minute buffer.`;
    screen.dataset.layout = classic ? 'classic' : 'combined';
    if(classic) {
      board.innerHTML = '<div class="venue-board-title"><span>DEPARTURES</span><span>London King’s Cross</span></div><div class="departure-head" aria-hidden="true"><span>TIME</span><span>DESTINATION</span><span>PLAT.</span></div>' +
        [['14:03','Leeds','6'],['14:12','Cambridge','8'],['14:18','Edinburgh','2'],['14:25','York','4']].map(r=>`<div class="departure-row"><span>${r[0]}</span><div>${r[1]}<small>On time</small></div><span>${r[2]}</span></div>`).join('');
      document.getElementById('example-note').textContent = 'Classic railway board example. Fictional hotel branding and sample departures — not live information.';
    } else {
      board.innerHTML = '<div class="venue-board-title"><span>NEARBY DEPARTURES</span><span>Balham</span></div><div class="combined-head" aria-hidden="true"><span class="destination-heading">TOWARDS</span><span>DUE</span><span>LEAVE IN</span></div>' + departures.map(d=>{
        const journey=config.stops[d.stop][travel],leave=d.due-journey-config.buffer;
        const label=leave<0 ? 'Too soon' : leave===0 ? 'Now' : `${leave} min`;
        return `<div class="combined-row"><span class="service-kind">${icon(d.kind)}</span><div>${d.destination}<small>${d.kind}${d.route?' '+d.route:''} · ${d.detail}<br>${journey} min ${travel==='walk'?'walk':'cycle'}</small></div><span class="due-time">${d.due} min</span><strong class="leave-time">${label}</strong></div>`;
      }).join('');
      document.getElementById('example-note').textContent = `Combined Balham board concept. Fictional venue, sample departures and estimated ${travel==='walk'?'walking':'cycling'} times — not live information.`;
    }
  }
  document.querySelectorAll('[data-venue]').forEach(button => button.addEventListener('click', () => {
    selected=button.dataset.venue;
    const brand = brands[selected];
    document.querySelectorAll('[data-venue]').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    document.getElementById('venue-name').textContent = brand.name;
    document.getElementById('venue-mark').textContent = brand.mark;
    document.getElementById('venue-tagline').textContent = brand.tagline;
    document.getElementById('venue-message').textContent = brand.message;
    screen.style.setProperty('--venue', brand.colour);
    screen.style.setProperty('--venue-text', brand.text);
    screen.style.setProperty('--logo-bg', brand.logo);
    screen.style.setProperty('--logo-text', brand.markColour);
    renderBoard();
  }));
  document.querySelectorAll('[data-travel]').forEach(button=>button.addEventListener('click',()=>{
    if(button.hidden) return;
    travel=button.dataset.travel;
    renderBoard();
  }));
  form.addEventListener('input',event=>event.target.setCustomValidity(''));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    for(const name of ['walkLabel','cycleLabel']) {
      const field=form.elements.namedItem(name);
      field.setCustomValidity(field.value.trim() ? '' : 'Enter a button label.');
    }
    if(!form.reportValidity()) return;
    const values=new FormData(form);
    config.buttons=values.get('buttons');
    config.defaultTravel=values.get('defaultTravel');
    config.walkLabel=values.get('walkLabel').trim();
    config.cycleLabel=values.get('cycleLabel').trim();
    config.buffer=Number(values.get('buffer'));
    for(const stop of Object.keys(config.stops)) {
      config.stops[stop].walk=Number(values.get(stop+'Walk'));
      config.stops[stop].cycle=Number(values.get(stop+'Cycle'));
    }
    travel=['walk','cycle'].includes(config.buttons) ? config.buttons : config.defaultTravel;
    renderBoard();
    document.getElementById('settings-status').textContent='Example updated. Your changes only apply to this preview.';
  });
  form.addEventListener('reset',()=>{
    config=defaults();
    travel=config.defaultTravel;
    form.querySelectorAll('input').forEach(input=>input.setCustomValidity(''));
    renderBoard();
    document.getElementById('settings-status').textContent='Example reset to its original settings.';
  });
  renderBoard();
})();
