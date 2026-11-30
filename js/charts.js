(() => {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.font.family = "'DM Sans', sans-serif";
  Chart.defaults.color = '#64758a';
  const years = Array.from({length: 10}, (_, i) => String(2016 + i));
  const definitions = [
    {id:'gdpChart', code:'NY.GDP.MKTP.KD.ZG', label:'Зростання ВВП', color:'#245b91'},
    {id:'inflationChart', code:'FP.CPI.TOTL.ZG', label:'Інфляція', color:'#4b83b8'},
    {id:'unemploymentChart', code:'SL.UEM.TOTL.ZS', label:'Безробіття', color:'#6d91b5'},
    {id:'deficitChart', code:'GC.NLD.TOTL.GD.ZS', label:'Бюджетний баланс', color:'#9a8051'},
    {id:'fdiChart', code:'BX.KLT.DINV.WD.GD.ZS', label:'ПІІ, чистий приплив', color:'#438b7c'},
    {id:'tradeChart', code:'NE.RSB.GNFS.ZS', label:'Торговельний баланс', color:'#7b77a8'},
    {id:'energyChart', code:'EG.IMP.CONS.ZS', label:'Чистий імпорт енергії', color:'#b07b55'}
  ];
  const status = document.getElementById('dataStatus');
  const cache = new Map();
  async function getSeries(code) {
    if (cache.has(code)) return cache.get(code);
    const url = `https://api.worldbank.org/v2/country/BGR/indicator/${code}?date=2016:2025&format=json&per_page=100`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    const rows = Array.isArray(json?.[1]) ? json[1] : [];
    const values = new Map(rows.map(row => [String(row.date), row.value == null ? null : Number(row.value)]));
    const series = years.map(y => values.has(y) ? values.get(y) : null);
    cache.set(code, series);
    return series;
  }
  async function getEurostatDebtSeries() {
    const url = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10dd_edpt1?lang=en&freq=A&unit=PC_GDP&sector=S13&na_item=GD&geo=BG&sinceTimePeriod=2016&untilTimePeriod=2025';
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Eurostat HTTP ${response.status}`);
    const json = await response.json();
    const ids = json.id || [];
    const sizes = json.size || [];
    const timePos = ids.indexOf('time');
    const geoPos = ids.indexOf('geo');
    if (timePos < 0 || geoPos < 0 || !json.dimension?.time?.category?.index) throw new Error('Невідома структура відповіді Eurostat');
    const timeIndex = json.dimension.time.category.index;
    const geoIndex = json.dimension.geo.category.index;
    const bgIndex = geoIndex.BG;
    const series = years.map(year => {
      const yearIndex = timeIndex[year];
      if (yearIndex === undefined || bgIndex === undefined) return null;
      const coords = ids.map((id, i) => id === 'time' ? yearIndex : id === 'geo' ? bgIndex : 0);
      let flat = 0;
      for (let i = 0; i < coords.length; i++) flat = flat * sizes[i] + coords[i];
      const value = json.value?.[flat];
      return value === undefined || value === null ? null : Number(value);
    });
    return series;
  }
  function renderChart(canvas, def, values) {
    new Chart(canvas, {
      type:'line',
      data:{labels:years,datasets:[{label:def.label,data:values,borderColor:def.color,backgroundColor:def.color+'18',borderWidth:2.5,pointRadius:3,pointHoverRadius:5,pointBackgroundColor:'#fff',pointBorderColor:def.color,pointBorderWidth:2,fill:true,tension:.28,spanGaps:false}]},
      options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{display:false},tooltip:{backgroundColor:'#102b50',padding:11,callbacks:{label:ctx=>`${ctx.dataset.label}: ${ctx.parsed.y == null ? 'немає даних' : ctx.parsed.y.toFixed(2)+'%'}`}}},scales:{x:{grid:{display:false},ticks:{font:{size:10}}},y:{grid:{color:'#edf1f5'},ticks:{font:{size:10},callback:v=>v+'%'}}}}
    });
  }
  async function draw(def) {
    const canvas = document.getElementById(def.id);
    if (!canvas) return 'skip';
    try {
      const values = await getSeries(def.code);
      renderChart(canvas, def, values);
      return 'ok';
    } catch (error) {
      const note = document.createElement('p'); note.className='data-error'; note.textContent='Не вдалося завантажити цей ряд. Перевірте з’єднання або відкрийте першоджерело статистики.';
      canvas.parentElement.appendChild(note);
      return 'error';
    }
  }
  async function drawDebt() {
    const canvas = document.getElementById('debtChart');
    if (!canvas) return 'skip';
    try {
      const values = await getEurostatDebtSeries();
      renderChart(canvas, {label:'Загальний державний борг (Євростат)',color:'#173d68'}, values);
      return 'ok';
    } catch (error) {
      const note = document.createElement('p'); note.className='data-error'; note.textContent='Не вдалося завантажити ряд державного боргу з Eurostat. Перевірте з’єднання або скористайтеся посиланням на Eurostat у джерелах.';
      canvas.parentElement.appendChild(note);
      return 'error';
    }
  }
  Promise.all([...definitions.map(draw), drawDebt()]).then(results => {
    const ok = results.filter(x=>x==='ok').length;
    if (status) status.textContent = `Завантажено ${ok} із ${results.length} статистичних рядів. Державний борг — Eurostat (загальний борг сектору державного управління); інші індикатори — World Bank. Роки без опублікованого значення відображаються як пропуски.`;
  });
})();
