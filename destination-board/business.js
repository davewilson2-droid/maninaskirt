(() => {
  const brands = {
    cafe: {name:'Platform Coffee',mark:'P',tagline:'COFFEE, COMPANY & CONNECTIONS',message:'A good coffee. A well-timed goodbye.',colour:'#315b45',text:'#ffffff',logo:'#ffffff',markColour:'#315b45',layout:'combined'},
    hotel: {name:'Station House',mark:'S',tagline:'A GOOD STAY. A SMOOTH JOURNEY.',message:'Your next adventure starts at reception.',colour:'#243f5e',text:'#ffffff',logo:'#e8dbbb',markColour:'#243f5e',layout:'classic'},
    workplace: {name:'Northside Works',mark:'N',tagline:'A PLACE TO DO GOOD WORK.',message:'Good work today. Have a great journey home.',colour:'#edc14e',text:'#182820',logo:'#182820',markColour:'#edc14e',layout:'combined'}
  };
  const departures = [
    {kind:'TRAIN',destination:'London Victoria',detail:'Balham station',due:8,walk:4,cycle:2},
    {kind:'TUBE',destination:'Northbound',detail:'Northern line',due:5,walk:3,cycle:2},
    {kind:'TUBE',destination:'Morden',detail:'Southbound',due:7,walk:3,cycle:2},
    {kind:'BUS',route:'155',destination:'Elephant &amp; Castle',detail:'Balham Station · Stop B',due:2,walk:1,cycle:1},
    {kind:'BUS',route:'155',destination:'St George’s Hospital',detail:'Balham Station · Stop C',due:9,walk:2,cycle:1}
  ];
  const screen = document.getElementById('venue-screen');
  const board = document.getElementById('venue-board');
  let selected = 'cafe', travel = 'walk';
  function renderBoard() {
    const classic = brands[selected].layout === 'classic';
    document.getElementById('travel-example').hidden = classic;
    screen.dataset.layout = classic ? 'classic' : 'combined';
    if(classic) {
      board.innerHTML = '<div class="venue-board-title"><span>DEPARTURES</span><span>London King’s Cross</span></div><div class="departure-head" aria-hidden="true"><span>TIME</span><span>DESTINATION</span><span>PLAT.</span></div>' +
        [['14:03','Leeds','6'],['14:12','Cambridge','8'],['14:18','Edinburgh','2'],['14:25','York','4']].map(r=>`<div class="departure-row"><span>${r[0]}</span><div>${r[1]}<small>On time</small></div><span>${r[2]}</span></div>`).join('');
      document.getElementById('example-note').textContent = 'Classic railway board example. Fictional hotel branding and sample departures — not live information.';
    } else {
      board.innerHTML = '<div class="venue-board-title"><span>NEARBY DEPARTURES</span><span>Balham</span></div><div class="combined-head" aria-hidden="true"><span>SERVICE</span><span>TOWARDS</span><span>DUE</span><span>LEAVE IN</span></div>' + departures.map(d=>{
        const journey=d[travel],leave=d.due-journey-1;
        const label=leave<0 ? 'Next one' : leave===0 ? 'Now' : `${leave} min`;
        return `<div class="combined-row"><span class="service-kind ${d.route?'bus-kind':''}">${d.route||d.kind}${d.route?'<small>BUS</small>':''}</span><div>${d.destination}<small>${d.detail} · ${journey} min ${travel==='walk'?'walk':'cycle'}</small></div><span class="due-time">${d.due} min</span><strong class="leave-time">${label}</strong></div>`;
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
    travel=button.dataset.travel;
    document.querySelectorAll('[data-travel]').forEach(other=>other.setAttribute('aria-pressed',String(other===button)));
    renderBoard();
  }));
  renderBoard();
})();
