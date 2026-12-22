let homeSiteFilter='all';

function getHomeSiteCategory(sub){
  if(sub&&sub.status==='approved')return 'approved';
  if(sub)return 'pending';
  return 'not_done';
}

function setHomeSiteFilter(filter){
  homeSiteFilter=filter;
  showHomeScreen();
}

async function showHomeScreen(){
  currentScreen=0;
  document.getElementById('headerBar').classList.add('hidden');
  document.getElementById('navBar').classList.add('hidden');
  const el=document.getElementById('screen0');
  el.classList.remove('hidden');
  const mySites=isEngineer()?sites.filter(s=>(session.assigned_sites||[]).includes(s.site_name)):sites;
  const todayStr=new Date().toISOString().split('T')[0];
  const isToday=progressDate===todayStr;
  const dateLabel=isToday?'Today':new Date(progressDate+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  try{
    const{data,error}=await sb.from('dgr_submissions').select('id,site_name,status,submitted_by_name,created_at,review_note,reviewed_by,reviewed_at').eq('report_date',progressDate);
    if(error)throw error;
    todaySubmissions={};
    if(data)data.forEach(d=>{todaySubmissions[d.site_name]=d;});
  }catch(e){
    // Do not leave this silent: an empty todaySubmissions makes every site look
    // "not submitted", which is indistinguishable from a genuine backlog.
    console.warn('[DGR] submissions load failed for',progressDate,e&&e.message);
    if(typeof showToast==='function')showToast('Status load failed — list may be stale','error');
  }

  // Fetch rejected submissions from last 7 days (Needs Attention)
  let rejectedItems=[];
  try{
    const since=new Date();since.setDate(since.getDate()-7);
    const sinceStr=since.toISOString().split('T')[0];
    const mySiteNames=mySites.map(s=>s.site_name);
    if(mySiteNames.length){
      const{data:rj,error:rjErr}=await sb.from('dgr_submissions')
        .select('id,site_name,report_date,review_note,reviewed_by,status')
        .eq('status','rejected')
        .in('site_name',mySiteNames)
        .gte('report_date',sinceStr)
        .order('report_date',{ascending:false});
      if(rjErr)throw rjErr;
      rejectedItems=rj||[];
    }
  }catch(e){console.warn('[DGR] rejected list load failed:',e&&e.message);}

  // Parse display note for each rejected item (review_note may be JSON)
  rejectedItems=rejectedItems.map(r=>{
    let dn=r.review_note||'';
    try{const p=JSON.parse(dn);dn=p.general||(Object.keys(p).filter(k=>k!=='general').length>0?`${Object.keys(p).filter(k=>k!=='general').length} field(s) flagged`:'');}
    catch(e){}
    return{...r,_dn:dn||'Rejected'};
  });

  // Site check-in comes from the expense portal (attendance.js); never blocks the screen
  let attendanceCard='';
  try{attendanceCard=await buildAttendanceCard();}catch(e){}
  // Engineers: report-a-problem button and their open tickets. Managers and up:
  // the counts that need them. Both live in tickets.js; neither blocks the screen.
  let jobsCard='',summaryCard='';
  try{jobsCard=typeof buildEngineerJobsCard==='function'?await buildEngineerJobsCard():'';}catch(e){}
  try{summaryCard=typeof buildManagerSummary==='function'?await buildManagerSummary():'';}catch(e){}

  let approved=0,pending=0,notDone=0;
  mySites.forEach(s=>{
    const sub=todaySubmissions[s.site_name];
    const category=getHomeSiteCategory(sub);
    if(category==='approved')approved++;
    else if(category==='pending')pending++;
    else notDone++;
  });
  const dateStr=new Date().toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
  // Cleaning prompt is an engineer's job; managers reach the summary from their cards
  let cleaningCard='';
  if(isEngineer()){try{ cleaningCard=await buildCleaningCard(mySites.map(s=>s.site_name)); }catch(e){}}
  const total=mySites.length||1;
  const reportedPct=Math.round(((approved+pending)/total)*100);
  const filteredSites=mySites.filter(s=>{
    if(homeSiteFilter==='all')return true;
    const sub=todaySubmissions[s.site_name];
    return getHomeSiteCategory(sub)===homeSiteFilter;
  });

  const needsAttentionHtml=rejectedItems.length>0?`
    <div style="margin:8px 14px 0">
      <div style="font-size:10px;font-weight:700;color:var(--red);text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px">⚠️ Needs Attention</div>
      ${rejectedItems.map(r=>`
        <div onclick="editSubmission('${r.id}')" style="background:var(--red-light);border:1.5px solid var(--red-border);border-radius:10px;padding:10px 14px;margin-bottom:6px;cursor:pointer">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:13px;font-weight:700;color:var(--text)">${escHtml(r.site_name)}</span>
            <span style="font-size:10px;color:var(--red);font-weight:600">${new Date(r.report_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</span>
          </div>
          <div style="font-size:11px;color:var(--red);margin-top:4px">❌ ${escHtml(r._dn||'No reason given')} — by ${escHtml(r.reviewed_by||'Admin')}</div>
          <div style="font-size:10px;color:var(--red);margin-top:3px;font-weight:500">Tap to edit &amp; resubmit →</div>
        </div>`).join('')}
    </div>` : '';

  el.innerHTML=`
    <div class="home-header">
      <div class="home-header-row">
        <div>
          <div class="home-header-brand">PM KUSUM · Stockwell Solar</div>
          <div class="home-header-title">Field Reports</div>
          <div style="font-size:10px;opacity:.65;margin-top:2px">${dateStr} · ${session.name||session.phone}</div>
        </div>
        <button class="home-logout" onclick="logout()">Logout</button>
      </div>
    </div>
    ${attendanceCard}
    ${summaryCard}
    ${cleaningCard}
    ${jobsCard}
    <div class="home-progress">
      <div class="home-progress-top">
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
            <button onclick="changeProgressDate(-1)" style="background:none;border:none;cursor:pointer;padding:0 4px;color:var(--primary);font-size:26px;line-height:1">‹</button>
            <input type="date" value="${progressDate}" max="${todayStr}" onchange="progressDate=this.value;show5Day=false;showHomeScreen()" style="border:none;background:none;font-size:13px;font-weight:700;color:var(--text);cursor:pointer;padding:0;width:120px;outline:none">
            <button onclick="changeProgressDate(1)" style="background:none;border:none;cursor:pointer;padding:0 4px;font-size:26px;line-height:1;${isToday?'opacity:.2;pointer-events:none;color:var(--gray);':'color:var(--primary);'}">›</button>
          </div>
          <div class="home-progress-num">${approved+pending} <span>/ ${mySites.length} sites</span></div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px">
          <div class="home-progress-pct">${reportedPct}% reported</div>
          <button onclick="toggle5Day()" style="font-size:9px;color:var(--primary);background:none;border:none;cursor:pointer;padding:0;font-weight:600;letter-spacing:.02em">${show5Day?'Hide ↑':'5 Days ↗'}</button>
        </div>
      </div>
      <div class="home-progress-bar"><div class="home-progress-fill" style="width:${reportedPct}%"></div></div>
      <div class="home-progress-chips">
        <span class="hpchip hpchip-green${homeSiteFilter==='approved'?' active':''}" onclick="setHomeSiteFilter('${homeSiteFilter==='approved'?'all':'approved'}')">✓ ${approved} Approved</span>
        <span class="hpchip hpchip-amber${homeSiteFilter==='pending'?' active':''}" onclick="setHomeSiteFilter('${homeSiteFilter==='pending'?'all':'pending'}')">◷ ${pending} Pending</span>
        <span class="hpchip hpchip-gray${homeSiteFilter==='not_done'?' active':''}" onclick="setHomeSiteFilter('${homeSiteFilter==='not_done'?'all':'not_done'}')">○ ${notDone} Not done</span>
      </div>
      ${show5Day?await build5DayPanel(mySites):''}
    </div>
    ${needsAttentionHtml}
    <div style="font-size:10px;font-weight:600;color:var(--gray);text-transform:uppercase;letter-spacing:.06em;padding:12px 14px 4px">${isEngineer()?'Your Sites':'Sites'}</div>
    <div style="padding:0 14px 80px">
    ${filteredSites.map(s=>{
      const sub=todaySubmissions[s.site_name];
      const isRejected=sub&&(sub.status==='rejected'||(sub.status==='pending'&&!!(sub.review_note&&String(sub.review_note).trim())));
      let iconCls='site-icon-todo',iconHtml='<span class="material-symbols-outlined" style="font-size:20px;color:var(--gray)">solar_power</span>';
      let badgeHtml=isEngineer()?`<span class="badge badge-gray">Fill now →</span>`:`<span class="badge badge-gray">Not filed</span>`;
      if(sub&&sub.status==='approved'){
        iconCls='site-icon-ok';
        iconHtml='<span class="material-symbols-outlined" style="font-size:20px;color:#16a34a;font-variation-settings:\'FILL\' 1">check_circle</span>';
        badgeHtml='<span class="badge badge-green">Approved</span>';
      } else if(isRejected){
        iconCls='site-icon-pending';
        iconHtml='<span class="material-symbols-outlined" style="font-size:20px;color:var(--red)">cancel</span>';
        badgeHtml='<span class="badge badge-red">Rejected</span>';
      } else if(sub){
        iconCls='site-icon-pending';
        iconHtml='<span class="material-symbols-outlined" style="font-size:20px;color:#a16207">schedule</span>';
        badgeHtml='<span class="badge badge-yellow">Pending</span>';
      }
      const cap=s.dc_capacity_kw?`${s.dc_capacity_kw} kW · ${s.inverter_count||'?'} inv`:'Not configured';
      let rejNote='';
      if(isRejected&&sub.review_note){
        const _raw=String(sub.review_note);
        try{const _p=JSON.parse(_raw);rejNote=_p.general||(Object.keys(_p).filter(k=>k!=='general').length>0?`${Object.keys(_p).filter(k=>k!=='general').length} field(s) flagged`:'');}
        catch(e){rejNote=_raw;}
      }
      const rejBy=isRejected&&sub.reviewed_by?String(sub.reviewed_by):'Admin';
      return `<div style="margin-bottom:10px">
        <div class="site-card-new" style="${isRejected?'border:1.5px solid var(--red-border);border-radius:12px 12px '+(rejNote?'0 0':'12px 12px')+';margin-bottom:0':''}" onclick="${isRejected?`editSubmission('${sub.id}')`:`startDGR('${s.site_name}')`}">
          <div class="site-icon ${iconCls}">${iconHtml}</div>
          <div class="site-card-info">
            <div class="site-card-name">${s.site_name}</div>
            <div class="site-card-cap">${cap}</div>
          </div>
          <div style="display:flex;align-items:center;gap:4px">${badgeHtml}<span class="material-symbols-outlined" style="font-size:18px;color:var(--gray)">chevron_right</span></div>
        </div>
        ${rejNote?`<div onclick="editSubmission('${sub.id}')" style="background:var(--red-light);border:1.5px solid var(--red-border);border-top:none;border-radius:0 0 12px 12px;padding:8px 14px;cursor:pointer">
          <div style="font-size:11px;color:var(--red);font-weight:600">❌ ${escHtml(rejNote)} — by ${escHtml(rejBy)}</div>
          <div style="font-size:10px;color:var(--red);margin-top:3px;font-weight:500">Tap to edit &amp; resubmit →</div>
        </div>`:''}
      </div>`;
    }).join('')}
    ${mySites.length===0?'<div class="card" style="text-align:center;color:var(--gray);padding:20px">No sites assigned. Contact your admin.</div>':''}
    ${mySites.length>0&&filteredSites.length===0?'<div class="card" style="text-align:center;color:var(--gray);padding:20px">No sites match this filter</div>':''}
    </div>
  `;
}

// PROGRESS DATE NAV
function changeProgressDate(delta){
  const d=new Date(progressDate+'T00:00:00');
  d.setDate(d.getDate()+delta);
  const next=d.toISOString().split('T')[0];
  const todayStr=new Date().toISOString().split('T')[0];
  if(next>todayStr)return;
  progressDate=next;
  show5Day=false;
  showHomeScreen();
}
function toggle5Day(){show5Day=!show5Day;showHomeScreen();}
async function build5DayPanel(mySites){
  const dates=[];
  const base=new Date(progressDate+'T00:00:00');
  for(let i=0;i<5;i++){const d=new Date(base);d.setDate(base.getDate()-i);dates.push(d.toISOString().split('T')[0]);}
  let q=sb.from('dgr_submissions').select('site_name,status,report_date').in('report_date',dates);
  if(isEngineer())q=q.eq('submitted_by_phone',session.phone);
  let data=[];
  try{const r=await q;data=r.data||[];}catch(e){}
  const byDate={};
  dates.forEach(d=>{byDate[d]={approved:0,pending:0};});
  data.forEach(r=>{
    if(!byDate[r.report_date])return;
    if(r.status==='approved')byDate[r.report_date].approved++;
    else byDate[r.report_date].pending++;
  });
  const total=mySites.length||1;
  const todayStr=new Date().toISOString().split('T')[0];
  const rows=dates.map(d=>{
    const{approved,pending}=byDate[d];
    const left=total-approved-pending;
    const pct=Math.round(((approved+pending)/total)*100);
    const isSelected=d===progressDate;
    const label=d===todayStr?'Today':new Date(d+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'});
    return `<tr style="cursor:pointer;${isSelected?'background:#eef2ff;':''}border-bottom:1px solid var(--border)" onclick="progressDate='${d}';show5Day=true;showHomeScreen()">
      <td style="padding:6px 6px;font-size:10px;font-weight:${isSelected?'700':'400'}">${label}</td>
      <td style="padding:6px 6px;font-size:10px;color:var(--green-dark);text-align:center">${approved}</td>
      <td style="padding:6px 6px;font-size:10px;color:var(--amber);text-align:center">${pending}</td>
      <td style="padding:6px 6px;font-size:10px;color:var(--gray);text-align:center">${left}</td>
      <td style="padding:6px 6px;font-size:10px;font-weight:600;text-align:right">${pct}%</td>
    </tr>`;
  }).join('');
  return `<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:6px">
    <table style="width:100%;border-collapse:collapse">
      <thead><tr style="border-bottom:1px solid var(--border)">
        <th style="padding:3px 6px;font-size:9px;color:var(--gray);font-weight:600;text-align:left">Date</th>
        <th style="padding:3px 6px;font-size:9px;color:var(--green-dark);font-weight:600;text-align:center">✓ App</th>
        <th style="padding:3px 6px;font-size:9px;color:var(--amber);font-weight:600;text-align:center">◷ Pend</th>
        <th style="padding:3px 6px;font-size:9px;color:var(--gray);font-weight:600;text-align:center">○ Left</th>
        <th style="padding:3px 6px;font-size:9px;color:var(--gray);font-weight:600;text-align:right">%</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

// START DGR
// Never guess an inverter count or capacity. A wrong count silently produces a
// wrong DGR — that is exactly how the Sep-2026 site_config wipe stayed invisible
// for two days: every affected site quietly fell back to 6 inverters and nobody
// saw an error. Missing config must block the report, not be papered over.
function getSiteInvCount(site){
  const n=site?parseInt(site.inverter_count,10):NaN;
  return Number.isFinite(n)&&n>0?n:null;
}
function missingSiteConfig(site){
  if(!site)return['site not found in config'];
  const miss=[];
  if(!getSiteInvCount(site))miss.push('inverter count');
  if(!(parseFloat(site.dc_capacity_kw)>0))miss.push('DC capacity');
  return miss;
}
function warnSiteConfig(siteName,miss){
  const msg=`${siteName}: ${miss.join(' & ')} missing in site config — contact admin`;
  if(typeof showToast==='function')showToast(msg,'error');
  else alert(msg);
}
function startDGR(siteName){
  const site=sites.find(s=>s.site_name===siteName);
  const miss=missingSiteConfig(site);
  if(miss.length){warnSiteConfig(siteName,miss);return;}
  const n=getSiteInvCount(site);
  formData={
    site_name:siteName,
    report_date:new Date().toISOString().split('T')[0],
    dc_capacity_kw:site?site.dc_capacity_kw:null,
    ac_capacity_kw:site?site.ac_capacity_kw:null,
    inverter_count:n,
    strings_per_inv:site?site.strings_per_inv:[],
    submitted_by_name:session.name||session.phone,
    submitted_by_phone:session.phone,
    // Inverter
    inv_gen:new Array(n).fill(0),
    inv_strings_count:new Array(n).fill(''),
    inv_module_wp:new Array(n).fill(''),
    inv_modules_cleaned:new Array(n).fill(null).map(()=>({cleaned:'',total:''})),
    total_gen_kwh:0,
    // Performance
    peak_radiation_wm2:null,poa_kwh_m2:null,peak_power_kwh:null,
    poa_missing_reason:'',
    late_reason:'',
    dc_cuf_pct:0,ac_cuf_pct:0,pr_pct:0,
    // Grid outage
    grid_outage:false,
    grid_outage_details:[],
    // Plant outage
    plant_outage:false,
    plant_outage_details:[],
    // Transformer
    wti_c:null,wti_peak_time:'',
    oti_c:null,oti_peak_time:'',
    mog_level:'',
    silica_gel:'',
    // Cleaning
    cleaning_c1_status:'not-started',cleaning_c1_tds:null,
    cleaning_c2_status:'not-started',cleaning_c2_tds:null,
    cleaning_c3_status:'not-started',cleaning_c3_tds:null,
    modules_cleaned_today:null,modules_total:null,
    grass_rows_cleaned:null,grass_rows_uncleaned:null,grass_rows_total:null,
    cameras_total:null,cameras_working:null,cameras_not_working:null,
    // Weather
    // Rejection flags — cleared for fresh DGR
    _isRejectedEdit:false,_rejectionNote:'',_reviewedBy:'',
    // Weather
    weather:'',
    rain:false,rain_intensity:'',rain_modules_cleaned:false,
    weather_avg_ambient_c:null,weather_max_ambient_c:null,
    weather_avg_module_c:null,weather_max_module_c:null,
    daily_activity:'',
    remarks:'',
    image_urls:[]
  };
  photoFiles={};
  acknowledgements={inv_zero:false,pr_low:false,temp_high:false,strings_over:false};
  fetchWeatherAuto(site);
  goToScreen(1);
}

async function editSubmission(id){
  try{
    const{data,error}=await sb.from('dgr_submissions').select('*').eq('id',id).single();
    if(error||!data){alert('Could not load report to edit.');return;}
    if(isEngineer() && data.submitted_by_phone!==session.phone){
      alert('You can only edit your own reports.');
      return;
    }

    const site=sites.find(s=>s.site_name===data.site_name);
    // Prefer live config; else reuse the report's own inverter count (real
    // historical data). Never invent a number.
    const n=getSiteInvCount(site)||(Array.isArray(data.inv_gen)&&data.inv_gen.length?data.inv_gen.length:0);
    if(!n){
      alert(`${data.site_name}: inverter count missing in site config and in this report. Ask admin to fix the site first.`);
      return;
    }

    formData={
      ...data,
      inverter_count:n,
      strings_per_inv:(data.inv_strings||site?.strings_per_inv||[]),
      inv_gen:Array.isArray(data.inv_gen)?data.inv_gen:new Array(n).fill(0),
      inv_strings_count:Array.isArray(data.inv_strings_count)?data.inv_strings_count:new Array(n).fill(''),
      inv_module_wp:Array.isArray(data.inv_module_wp)&&data.inv_module_wp.length?data.inv_module_wp:new Array(n).fill(''),
      inv_modules_cleaned:Array.isArray(data.inv_modules_cleaned)?data.inv_modules_cleaned:new Array(n).fill(null).map(()=>({cleaned:'',total:''})),
      grid_outage_details:Array.isArray(data.grid_outage_details)?data.grid_outage_details:[],
      plant_outage_details:Array.isArray(data.plant_outage_details)?data.plant_outage_details:[],
    };

    if(formData.inv_gen.length!==n)formData.inv_gen=new Array(n).fill(0).map((_,i)=>+formData.inv_gen[i]||0);
    if(formData.inv_modules_cleaned.length!==n){
      const base=formData.inv_modules_cleaned||[];
      formData.inv_modules_cleaned=new Array(n).fill(null).map((_,i)=>base[i]||{cleaned:'',total:''});
    }

    photoFiles={};
    acknowledgements={inv_zero:false,pr_low:false,temp_high:false,strings_over:false};

    // Flag rejection edit mode — shown as locked banner in Screen 1
    const wasRejected = data.status==='rejected' || (data.status==='pending' && !!(data.review_note && String(data.review_note).trim()));
    const _fNotes = wasRejected ? getFieldNotes(data.review_note) : {};
    const _flaggedCount = Object.keys(_fNotes).filter(k=>k!=='general').length;
    formData._isRejectedEdit = wasRejected;
    formData._fieldNotes     = _fNotes;
    formData._rejectionNote  = wasRejected
      ? (_fNotes.general || (_flaggedCount>0 ? `${_flaggedCount} specific field${_flaggedCount>1?'s':''} flagged` : (data.review_note||'')))
      : '';
    formData._reviewedBy     = wasRejected ? (data.reviewed_by||'Admin') : '';

    switchTab('dgr');
    goToScreen(1);
  }catch(e){
    alert('Could not load report: '+(e?.message||e));
  }
}

// WEATHER AUTO
async function fetchWeatherAuto(site){
  if(!site||!site.latitude||!site.longitude)return;
  try{
    const d=formData.report_date;
    const url=`https://api.open-meteo.com/v1/forecast?latitude=${site.latitude}&longitude=${site.longitude}&hourly=temperature_2m,cloud_cover,shortwave_radiation,precipitation,wind_speed_10m&timezone=Asia/Kolkata&start_date=${d}&end_date=${d}`;
    const resp=await fetch(url);
    const json=await resp.json();
    if(!json.hourly)return;
    const h=json.hourly;
    const temps=[],clouds=[],ghis=[],precips=[];
    for(let i=8;i<=17;i++){
      if(h.temperature_2m[i]!=null)temps.push(h.temperature_2m[i]);
      if(h.cloud_cover[i]!=null)clouds.push(h.cloud_cover[i]);
      if(h.shortwave_radiation[i]!=null)ghis.push(h.shortwave_radiation[i]);
      if(h.precipitation[i]!=null)precips.push(h.precipitation[i]);
    }
    formData.weather_auto={
      gen_hours_temp_max:temps.length?Math.max(...temps):null,
      gen_hours_temp_avg:temps.length?+(temps.reduce((a,b)=>a+b,0)/temps.length).toFixed(1):null,
      gen_hours_cloud_pct:clouds.length?+(clouds.reduce((a,b)=>a+b,0)/clouds.length).toFixed(1):null,
      gen_hours_ghi_peak:ghis.length?Math.max(...ghis):null,
      gen_hours_ghi_sum:ghis.length?+ghis.reduce((a,b)=>a+b,0).toFixed(1):null,
      effective_sun_hours:ghis.filter(g=>g>200).length,
      precipitation_mm:precips.reduce((a,b)=>a+b,0),
      thermal_loss_pct:temps.length?+(Math.max(0,(Math.max(...temps)-25)*0.4)).toFixed(1):null
    };
  }catch(e){}
}

// NAVIGATION
function goToScreen(n){
  document.querySelectorAll('#screensWrap > div').forEach(d=>d.classList.add('hidden'));
  currentScreen=n;
  const el=document.getElementById('screen'+n);
  el.classList.remove('hidden');
  const hdr=document.getElementById('headerBar');
  const titles=['','Site & Date','Inverter Generation','Performance','Grid & Plant Outage','Transformer','Cleaning','Weather & Activity','Photos','Review & Submit'];
  if(n>=1&&n<=9){
    hdr.classList.remove('hidden');
    const sitePart=formData.site_name?` · ${formData.site_name}`:'';
    document.getElementById('headerTitle').textContent=(titles[n]||'')+sitePart;
    const kwhPart=n>=2&&formData.total_gen_kwh?` · ${(+formData.total_gen_kwh).toLocaleString('en-IN')} kWh`:'';
    document.getElementById('headerSub').textContent=`Step ${n} of 9${kwhPart}`;
    const badge=document.getElementById('headerBadge');
    if(n===2&&formData.inverter_count){
      const totalStr=(formData.strings_per_inv||[]).reduce((a,b)=>a+b,0);
      badge.innerHTML=`<span class="badge badge-blue">${formData.inverter_count} inv · ${totalStr} str</span>`;
    } else badge.innerHTML='';
    const dots=document.getElementById('progressDots');
    let dotsHtml='';
    for(let i=1;i<=9;i++){
      let cls='progress-dot';
      if(i<n)cls+=' done';else if(i===n)cls+=' active';
      dotsHtml+=`<div class="${cls}"></div>`;
    }
    dots.innerHTML=dotsHtml;
  } else hdr.classList.add('hidden');
  const nav=document.getElementById('navBar');
  if(n>=1&&n<=9){
    nav.classList.remove('hidden');
    const nextBtn=document.getElementById('btnNext');
    nextBtn.textContent=n===9?'Submit Report':'Next →';
    nextBtn.disabled=false;
  } else nav.classList.add('hidden');
  if(n===1)buildScreen1();
  else if(n===2)buildScreen2();
  else if(n===3)buildScreen3();
  else if(n===4)buildScreen4();
  else if(n===5)buildScreen5();
  else if(n===6)buildScreen6();
  else if(n===7)buildScreen7();
  else if(n===8)buildScreen8();
  else if(n===9)buildScreen9();
  else if(n===10)buildScreen10();
  document.getElementById('bottomTabs').classList.toggle('hidden',n>=1&&n<=10);
  window.scrollTo(0,0);
}
function goBack(){if(currentScreen>1)goToScreen(currentScreen-1);else switchTab('dgr');}
// ── ENTRY VALIDATION ─────────────────────────────────────────────────────────
// Hard errors block the screen (goNext) and the submit; they are values that
// cannot be true. Warnings need an acknowledgement on screen 9, like the
// existing zero-inverter / low-PR / hot-transformer checks.
//
// Limits come from the data, not guesses: the best site-day on record is
// 7.06 kWh/kWp (Ghewariya); no transformer has ever logged above 101°C.
// Strings above the configured design count is a WARNING, not an error --
// Sindhu-1 files more strings than site_config says 83% of the time, so
// the config is what's wrong there, and blocking would stop the report.
const VAL_MAX_SY=8;        // kWh per kWp per day, site and inverter
const VAL_MAX_POA=10;      // kWh/m² per day
const VAL_MAX_PEAK=1500;   // W/m²
const VAL_MAX_TEMP=120;    // °C, transformer winding or oil
// A grid outage only costs generation while the sun is up, so a window outside
// these hours is a wrong entry rather than a real loss.
// A string is MODULES_PER_STRING modules in series, so its DC rating follows the
// module wattage. That used to be frozen at 15.4 kW (28 x 550 Wp), which is right
// for most sites but wrong wherever the modules are not 550 Wp — Ratnania Cohra
// runs 740 Wp, Bidasar 691 Wp. The engineer now enters the wattage per inverter.
// NOTE: MODULES_PER_STRING stays fixed at 28. It is not 28 everywhere (Bidasar is
// ~22, Ratnania Cohra ~21), so those two sites still compute a wrong DC.
const MODULES_PER_STRING=28;
const VAL_MIN_WP=100, VAL_MAX_WP=1000;
// 550 is NOT an entry-time default. The box starts empty and the engineer has to
// fill it, because a site running 540 Wp would otherwise be filed as 550 forever
// by anyone who just tapped past a pre-filled box. This constant survives only as
// the historical fallback for reports written before the field existed, which is
// what export-offline.js, overview.js, sync-to-sheets and the dashboard use it for.
const DEFAULT_MODULE_WP=550;
// 0 when the wattage has not been entered, so DC and CUF show as em dash rather
// than as a number computed from a wattage nobody supplied.
function kwPerString(wp){
  const w=parseFloat(wp);
  if(!Number.isFinite(w)||w<VAL_MIN_WP||w>VAL_MAX_WP)return 0;
  return MODULES_PER_STRING*w/1000;
}
function invModuleWp(i){
  const a=formData.inv_module_wp||[];
  const w=parseFloat(a[i]);
  return Number.isFinite(w)?w:0;
}
function validateReport(screen){
  const errors=[],warnings=[];
  const err=(s,msg)=>{if(!screen||screen===s)errors.push({screen:s,msg});};
  const warn=(key,msg)=>{if(!screen||screen===9)warnings.push({key,msg});};
  const n=parseInt(formData.inverter_count,10)||0;
  const gen=formData.inv_gen||[], sc=formData.inv_strings_count||[], design=formData.strings_per_inv||[];
  // Screen 2: inverters
  let over=[], noWp=[];
  for(let i=0;i<n;i++){
    const g=parseFloat(gen[i])||0, s=parseFloat(sc[i])||0;
    if(g<0)err(2,`Inverter ${i+1}: generation minus me nahi ho sakti.`);
    const kwStr=kwPerString(invModuleWp(i));
    if(kwStr<=0)noWp.push(i+1);
    if(kwStr>0&&s>0&&g>s*kwStr*VAL_MAX_SY)
      err(2,`Inverter ${i+1}: ${g.toLocaleString('en-IN')} kWh bahut zyada hai. ${s} string se ek din me zyada se zyada ${Math.round(s*kwStr*VAL_MAX_SY).toLocaleString('en-IN')} kWh hi banti hai. kWh ya string ka number check karo.`);
    if(s>0&&design[i]>0&&s>design[i])over.push(`${i+1} (${s} of ${design[i]})`);
  }
  const dc=parseFloat(formData.dc_capacity_kw)||0, total=parseFloat(formData.total_gen_kwh)||0;
  if(dc>0&&total>dc*VAL_MAX_SY)
    err(2,`Total ${total.toLocaleString('en-IN')} kWh bahut zyada hai. ${dc.toLocaleString('en-IN')} kW ke plant se ek din me zyada se zyada ${Math.round(dc*VAL_MAX_SY).toLocaleString('en-IN')} kWh hi banti hai.`);
  if(noWp.length)err(2,`Inverter ${noWp.join(', ')} pe module ki watt (Wp) daalo \u2014 ${VAL_MIN_WP} se ${VAL_MAX_WP} ke beech.`);
  if(over.length)warn('strings_over',`Inverter ${over.join(', ')} pe string design se zyada hain. Number sahi hai to tick karke aage badho.`);
  // Screen 1: a late report has to say why
  const lk=lateKind();
  if(lk){
    const lr=(formData.late_reason||'').trim();
    if(!lr)err(1,lk==='past'
      ? 'Ye report purani date ki hai. Kyun late hui, wo likho.'
      : 'Shaam 6 se 10 baje ka time nikal gaya. Kyun late hui, wo likho.');
  }
  // Screen 3: performance
  const pr=parseFloat(formData.pr_pct)||0, poa=parseFloat(formData.poa_kwh_m2)||0, peak=parseFloat(formData.peak_radiation_wm2)||0;
  if(pr>100)err(3,`PR ${pr}% aa raha hai, jo 100% se upar nahi ho sakta. Ya to POA (${poa} kWh/m\u00b2) galat hai ya generation. POA dobara padho.`);
  if(poa>VAL_MAX_POA)err(3,`POA ${poa} kWh/m\u00b2 ek din me ho hi nahi sakti (zyada se zyada ${VAL_MAX_POA}). kWh/m\u00b2 daalo, W/m\u00b2 nahi.`);
  if(poa<=0){
    const r=(formData.poa_missing_reason||'').replace(/^Other:\s*/,'').trim();
    if(!r)err(3,'POA khaali hai. Ya to reading daalo, ya reason chuno ki kyun nahi mili.');
  }
  if(peak>VAL_MAX_PEAK)err(3,`Peak radiation ${peak} W/m\u00b2 bahut zyada hai (zyada se zyada ${VAL_MAX_PEAK}). Reading dobara dekho.`);
  // Screen 4: outage windows
  const win=(list,label,need,needLabel)=>list.forEach((o,i)=>{
    if(!o.from||!o.to){err(4,`${label} ${i+1}: "Kab se" aur "Kab tak" dono ka time daalo.`);return;}
    if(o.to<=o.from)err(4,`${label} ${i+1}: khatam hone ka time (${to12h(o.to)}) shuru hone ke time (${to12h(o.from)}) se pehle hai. AM/PM check karo.`);
    if(!o[need])err(4,`${label} ${i+1}: ${needLabel} select karo.`);
  });
  if(formData.grid_outage){
    win(formData.grid_outage_details||[],'Grid outage','reason','reason');
    (formData.grid_outage_details||[]).forEach((o,i)=>{
      if(!o.from||!o.to)return;
      const lo=`${String(GRID_HOUR_FROM).padStart(2,'0')}:00`, hi=`${String(GRID_HOUR_TO).padStart(2,'0')}:00`;
      if(o.from<lo||o.to>hi)
        err(4,`Grid outage ${i+1}: ${to12h(o.from)}\u2013${to12h(o.to)} generating hours ke bahar hai. Sirf ${to12h(lo)} se ${to12h(hi)} ke beech ka hissa likho.`);
    });
  }
  if(formData.plant_outage)win(formData.plant_outage_details||[],'Plant fault','fault_code','fault code');
  // Screen 6: grass cutting — both figures are required; 0 cleaned is a valid
  // answer (nothing cut today), an empty box is not.
  const grT=parseInt(formData.grass_rows_total,10);
  const grC=parseInt(formData.grass_rows_cleaned,10);
  if(!Number.isFinite(grT)||grT<=0)err(6,'Grass cutting: site pe total kitni row hain, wo daalo.');
  if(!Number.isFinite(grC)||grC<0)err(6,'Grass cutting: kitni row saaf hui wo daalo (ek bhi nahi to 0).');
  else if(Number.isFinite(grT)&&grT>0&&grC>grT)err(6,`Grass cutting: ${grC} row saaf batai hain par total ${grT} hi hain. Number check karo.`);
  // Screen 5: transformer
  const wti=parseFloat(formData.wti_c)||0, oti=parseFloat(formData.oti_c)||0;
  if(wti>VAL_MAX_TEMP)err(5,`WTI ${wti}\u00b0C hai. Koi transformer ${VAL_MAX_TEMP}\u00b0C se upar nahi chalta \u2014 reading dobara dekho.`);
  if(oti>VAL_MAX_TEMP)err(5,`OTI ${oti}\u00b0C hai. Koi transformer ${VAL_MAX_TEMP}\u00b0C se upar nahi chalta \u2014 reading dobara dekho.`);
  // Cameras: both figures required, and 0 is a real answer -- some sites have
  // no CCTV at all, and the old check rejected 0 as if the box were empty, so
  // those sites could not file. Only an empty box blocks now, never a zero.
  const cT=parseInt(formData.cameras_total,10), cW=parseInt(formData.cameras_working,10);
  if(!Number.isFinite(cT)||cT<0)err(5,'Camera: site pe total kitne camera hain wo daalo (ek bhi nahi to 0).');
  if(!Number.isFinite(cW)||cW<0)err(5,'Camera: kitne chalu hain wo daalo (ek bhi nahi to 0).');
  else if(Number.isFinite(cT)&&cT>=0&&cW>cT)err(5,`Camera: ${cW} chalu bataye hain par total ${cT} hi hain. Number check karo.`);
  return{errors,warnings};
}
// Shows the current screen's errors at its top; true when the screen may advance
function showScreenErrors(screen){
  const el=document.getElementById('screen'+screen);
  if(!el)return true;
  const old=document.getElementById('sValErr');if(old)old.remove();
  const{errors}=validateReport(screen);
  if(!errors.length)return true;
  const box=document.createElement('div');
  box.id='sValErr';box.className='error-box';box.style.marginBottom='10px';
  box.innerHTML=`<div style="font-weight:700;margin-bottom:4px">Aage badhne se pehle ye theek karo</div>`+errors.map(e=>`<div style="margin-top:3px">• ${escHtml(e.msg)}</div>`).join('');
  el.insertBefore(box,el.firstChild);
  box.scrollIntoView({behavior:'smooth',block:'start'});
  return false;
}

function goNext(){
  if(currentScreen>=1&&currentScreen<=6&&!showScreenErrors(currentScreen))return;
  if(currentScreen===1){
    // Time restriction: block today before 6 PM (Feature 1)
    const todayStr=new Date().toISOString().split('T')[0];
    if(formData.report_date===todayStr && new Date().getHours()<18){
      const banner=document.getElementById('s1TimeBanner');
      if(banner){banner.style.outline='2px solid var(--red)';banner.scrollIntoView({behavior:'smooth',block:'center'});}
      return;
    }
  }
  if(currentScreen===9){submitReport();return;}
  if(currentScreen<10)goToScreen(currentScreen+1);
}
// ── Submission window ───────────────────────────────────────────────────────
// A day's DGR belongs in the 18:00–22:00 slot after that day's generation is in.
// Earlier is blocked outright. Later, or for a past date, is still allowed but
// has to carry a reason, so the habit forms without stranding anyone at night.
// GRACE_UNTIL is the date up to which the screen also warns that this will
// tighten to an approval; drop or move it from dgr_settings.late_grace_until.
const SUBMIT_OPEN_HOUR=18;
const SUBMIT_CLOSE_HOUR=22;
function graceUntil(){
  const v=(appSettings&&appSettings.late_grace_until)||'';
  return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
}
function graceDaysLeft(){
  const g=graceUntil();if(!g)return 0;
  const d=Math.ceil((new Date(g+'T23:59:59')-new Date())/86400000);
  return d>0?d:0;
}
// Why this report counts as late, or '' when it is on time.
function lateKind(){
  const today=new Date().toISOString().split('T')[0];
  if(!formData.report_date)return '';
  if(formData.report_date<today)return 'past';
  if(formData.report_date===today&&new Date().getHours()>=SUBMIT_CLOSE_HOUR)return 'after_hours';
  return '';
}
function onLateReason(v){
  formData.late_reason=(v||'').trim();
}
// SCREEN 1: SITE & DATE
function buildScreen1(){
  const el=document.getElementById('screen1');
  const mySites=isEngineer()?sites.filter(s=>(session.assigned_sites||[]).includes(s.site_name)):sites;

  // ── Time restriction check (Feature 1) ────────────────────────────────────
  const todayStr=new Date().toISOString().split('T')[0];
  const isToday=formData.report_date===todayStr;
  const nowHour=new Date().getHours();
  const nowMin=new Date().getMinutes();
  const timeBlocked=isToday&&nowHour<18;
  const timeStr=`${String(nowHour).padStart(2,'0')}:${String(nowMin).padStart(2,'0')}`;
  const lateK=timeBlocked?'':lateKind();
  const lateReason=formData.late_reason||'';
  const graceLeft=graceDaysLeft();

  // ── Rejection edit mode (Feature 3) ──────────────────────────────────────
  const isRejEdit=!!(formData._isRejectedEdit);
  const rejNote=formData._rejectionNote||'';
  const rejBy=formData._reviewedBy||'Admin';
  const rejFieldCount=Object.keys(formData._fieldNotes||{}).filter(k=>k!=='general').length;

  el.innerHTML=`
    ${isRejEdit?`
    <div style="background:var(--red-light);border:1.5px solid var(--red-border);border-radius:10px;padding:10px 14px;margin-bottom:10px">
      <div style="font-size:12px;font-weight:700;color:var(--red);margin-bottom:4px">❌ Rejected by ${escHtml(rejBy)}</div>
      ${rejNote?`<div style="font-size:12px;color:var(--red)">${escHtml(rejNote)}</div>`:''}
      ${rejFieldCount>0?`<div style="font-size:11px;color:var(--red);margin-top:4px">📌 ${rejFieldCount} specific field${rejFieldCount>1?'s':''} flagged — highlighted on inverter screen</div>`:''}
      <div style="font-size:10px;color:var(--red);margin-top:6px;font-weight:500">Edit the report below and resubmit →</div>
    </div>`:''}
    ${timeBlocked?`
    <div id="s1TimeBanner" style="background:var(--red-light);border:1.5px solid var(--red-border);border-radius:10px;padding:10px 14px;margin-bottom:10px">
      <div style="font-size:12px;font-weight:700;color:var(--red);margin-bottom:2px">⏰ Abhi submit nahi kar sakte</div>
      <div style="font-size:11px;color:var(--red)">Aaj ki DGR shaam 6 baje ke baad hi bhari ja sakti hai</div>
      <div style="font-size:10px;color:var(--red);margin-top:4px">Abhi ${to12h(timeStr)} ho rahe hain · pichhli date chunoge to abhi bhar sakte ho</div>
    </div>`:''}
    ${lateK?`
    <div style="background:var(--amber-light,#fef3c7);border:1.5px solid var(--amber,#f59e0b);border-radius:10px;padding:10px 14px;margin-bottom:10px">
      <div style="font-size:12px;font-weight:700;color:#92400e;margin-bottom:2px">⏱ Ye report late hai</div>
      <div style="font-size:11px;color:#92400e">${lateK==='past'
        ? `Ye ${new Date(formData.report_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})} ki hai, aaj ki nahi. Us din ka time shaam 6 se 10 tak tha.`
        : `Raat 10 baje time khatam ho gaya tha. Abhi ${to12h(timeStr)} ho rahe hain.`}</div>
      <div style="margin-top:8px">
        <label style="color:#92400e">Late kyun hui? <span style="color:var(--red)">*</span></label>
        <input type="text" id="s1LateReason" value="${escHtml(lateReason)}" placeholder="Reason likho"
          style="width:100%" onchange="onLateReason(this.value)">
      </div>
      ${graceLeft>0?`<div style="font-size:10px;color:#92400e;margin-top:8px;font-weight:600">
        ${graceLeft} din baaki &mdash; uske baad late report ke liye sirf reason kaafi nahi, manager se approval lena padega.
      </div>`:''}
    </div>`:''}
    <div class="card">
      <div class="card-title">Site details</div>
      <div style="margin-bottom:8px">
        <label>Site name</label>
        ${isRejEdit
          ?`<input type="text" value="${escHtml(formData.site_name||'')}" readonly class="readonly" style="background:#f1f5f9">`
          :`<select id="s1Site" class="${formData.site_name?'input-ok':''}" onchange="onSiteChange(this.value)">
              <option value="">Select site</option>
              ${mySites.map(s=>`<option value="${s.site_name}"${s.site_name===formData.site_name?' selected':''}>${s.site_name}</option>`).join('')}
            </select>`}
      </div>
      <div style="margin-bottom:8px">
        <label>Report date</label>
        ${isRejEdit
          ?`<input type="text" value="${formData.report_date||''}" readonly class="readonly" style="background:#f1f5f9">`
          :`<input type="date" id="s1Date" value="${formData.report_date}" class="input-ok" onchange="onDateChange(this.value)">`}
      </div>
      <div id="s1Duplicate"></div>
      <div class="grid-2" style="margin-top:6px">
        <div><label>DC capacity (kW)</label><input type="text" value="${formData.dc_capacity_kw||'—'}" readonly class="readonly"><div class="text-hint" style="margin-top:2px">Pre-configured</div></div>
        <div><label>AC capacity (kW)</label><input type="text" value="${formData.ac_capacity_kw||'—'}" readonly class="readonly"><div class="text-hint" style="margin-top:2px">Pre-configured</div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title">Submitted by</div>
      <input type="text" value="${formData.submitted_by_name||''}" readonly class="readonly">
    </div>
  `;
  if(!isRejEdit) checkDuplicate();
}
function onSiteChange(v){
  formData.site_name=v;
  const site=sites.find(s=>s.site_name===v);
  if(site){
    const miss=missingSiteConfig(site);
    if(miss.length){
      warnSiteConfig(v,miss);
      formData.site_name='';
      buildScreen1();
      return;
    }
    formData.dc_capacity_kw=site.dc_capacity_kw;
    formData.ac_capacity_kw=site.ac_capacity_kw;
    const n=getSiteInvCount(site);
    formData.inverter_count=n;
    formData.strings_per_inv=site.strings_per_inv||[];
    formData.inv_gen=new Array(n).fill(0);
    formData.inv_modules_cleaned=new Array(n).fill(null).map(()=>({cleaned:'',total:''}));
    fetchWeatherAuto(site);
  }
  buildScreen1();
}
function onDateChange(v){formData.report_date=v;buildScreen1();}
async function checkDuplicate(){
  const el=document.getElementById('s1Duplicate');
  if(!el||!formData.site_name||!formData.report_date){if(el)el.innerHTML='';return;}
  try{
    const{data,error}=await sb.from('dgr_submissions').select('id,submitted_by_name,created_at').eq('site_name',formData.site_name).eq('report_date',formData.report_date).single();
    // PGRST116 = no rows = no duplicate, the normal path. A real error must not
    // be reported to the engineer as "no duplicate exists".
    if(error&&error.code!=='PGRST116'){
      console.warn('[DGR] duplicate check failed:',error.message);
      el.innerHTML='<div class="warning-box">Could not check for an existing report — verify before submitting</div>';
      return;
    }
    if(data && (!formData.id || data.id!==formData.id)){
      const time=new Date(data.created_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
      el.innerHTML=`<div class="warning-box">Report already submitted at ${time} by ${data.submitted_by_name} — editing will overwrite</div>`;
    } else el.innerHTML='';
  }catch(e){el.innerHTML='';}
}

// DC PERFORMANCE CALCULATIONS
function calcDCPerf(n){
  const scArr=formData.inv_strings_count||[];
  const genArr=formData.inv_gen||[];
  const results=[];
  for(let i=0;i<n;i++){
    const sc=parseFloat(scArr[i])||0;
    const kwh=parseFloat(genArr[i])||0;
    const dc=sc>0?+(sc*kwPerString(invModuleWp(i))).toFixed(2):0;
    const dcCuf=dc>0&&kwh>0?+((kwh/(dc*24))*100).toFixed(2):0;
    results.push({sc,kwh,dc,dcCuf,loss:null,isBest:false,isWorst:false});
  }
  const validCufs=results.filter(r=>r.dcCuf>0).map(r=>r.dcCuf);
  const maxCuf=validCufs.length?Math.max(...validCufs):0;
  const minCuf=validCufs.length?Math.min(...validCufs):0;
  results.forEach(r=>{
    if(maxCuf>0&&r.dc>0&&r.kwh>0){
      r.loss=+(((maxCuf-r.dcCuf)*24*r.dc)/r.kwh).toFixed(2);
    }
    r.isBest=r.dcCuf>0&&r.dcCuf===maxCuf;
    r.isWorst=validCufs.length>1&&r.dcCuf>0&&r.dcCuf===minCuf&&minCuf!==maxCuf;
  });
  return results;
}

function getLossHtml(loss){
  if(loss===null||!isFinite(loss)||loss<0)return'<span class="inv-loss">—</span>';
  const v=+loss;
  if(v===0)return'<span class="loss-zero">0</span>';
  if(v<=4)return`<span class="loss-ok">${v}</span>`;
  if(v<=8)return`<span class="loss-attention">${v}<span class="loss-badge loss-badge-attention">⚠️ Need Attention</span></span>`;
  if(v<=15)return`<span class="loss-high">${v}<span class="loss-badge loss-badge-high">🔴 Check Required</span></span>`;
  return`<span class="loss-critical">${v}<span class="loss-badge loss-badge-critical">🔴 Critical Loss</span></span>`;
}
function getLossEmoji(loss){
  if(loss===null||!isFinite(loss)||loss<0)return'';
  const v=+loss;
  if(v===0)return'✅';
  if(v<=4)return'✅';
  if(v<=8)return'⚠️';
  if(v<=15)return'🔴';
  return'🔴';
}
function getLossLabel(loss){
  if(loss===null||!isFinite(loss)||loss<0)return'';
  const v=+loss;
  if(v===0)return'Best Performance';
  if(v<=4)return'Normal';
  if(v<=8)return'Need Attention';
  if(v<=15)return'Check Required';
  return'Critical Loss';
}
function updateDCPerfDisplay(n){
  const perf=calcDCPerf(n);
  perf.forEach((p,i)=>{
    const row=document.getElementById('invRow'+i);
    const dcEl=document.getElementById('s2dc'+i);
    const cufEl=document.getElementById('s2cuf'+i);
    // mobile elements
    const mobDc=document.getElementById('s2mob_dc'+i);
    const mobCuf=document.getElementById('s2mob_cuf'+i);
    const mobSy=document.getElementById('s2mob_sy'+i);
    if(row){
      // Keep the rejection field-note highlight; it is not a performance class.
      const noted=!!((formData._fieldNotes||{})['inv_'+i]);
      row.className='inv-row'+(noted?' inv-row-worst':'');
    }
    // desktop updates
    if(dcEl)dcEl.textContent=p.dc>0?p.dc+' kW':'—';
    if(cufEl)cufEl.textContent=p.dcCuf>0?p.dcCuf+'%':'—';
    const syEl=document.getElementById('s2sy'+i);
    if(syEl)syEl.textContent=p.dc>0?(p.kwh/p.dc).toFixed(2):'—';
    // mobile updates
    if(mobDc)mobDc.textContent=p.dc>0?p.dc+' kW':'—';
    if(mobCuf)mobCuf.textContent=p.dcCuf>0?p.dcCuf+'%':'—';
    if(mobSy)mobSy.textContent=p.dc>0?(p.kwh/p.dc).toFixed(2):'—';
  });
}

function onStringCount(idx,val){
  if(!formData.inv_strings_count)formData.inv_strings_count=[];
  const inp=document.getElementById('s2sc'+idx);
  if(val===''||val===null||val===undefined){
    formData.inv_strings_count[idx]='';
    updateDCPerfDisplay(formData.inverter_count||1);
    return;
  }
  const v=parseFloat(val);
  if(isNaN(v)||v<=0){
    formData.inv_strings_count[idx]='';
    if(inp)inp.value='';
    updateDCPerfDisplay(formData.inverter_count||1);
    return;
  }
  if(v>30){
    formData.inv_strings_count[idx]=30;
    if(inp)inp.value=30;
    updateDCPerfDisplay(formData.inverter_count||1);
    return;
  }
  formData.inv_strings_count[idx]=v;
  updateDCPerfDisplay(formData.inverter_count||1);
}

// SCREEN 2: INVERTER GENERATION
function buildScreen2(){
  const el=document.getElementById('screen2');
  const n=parseInt(formData.inverter_count,10);
  if(!Number.isFinite(n)||n<=0){
    el.innerHTML='<div class="error-box">Inverter count missing for this site — contact admin. Do not fill this report.</div>';
    return;
  }
  const strs=formData.strings_per_inv||[];
  if(!formData.inv_gen||formData.inv_gen.length!==n)formData.inv_gen=new Array(n).fill(0);
  if(!formData.inv_modules_cleaned||formData.inv_modules_cleaned.length!==n)
    formData.inv_modules_cleaned=new Array(n).fill(null).map(()=>({cleaned:'',total:''}));
  if(!Array.isArray(formData.inv_strings_count)||formData.inv_strings_count.length!==n)
    formData.inv_strings_count=new Array(n).fill('');
  if(!Array.isArray(formData.inv_module_wp)||formData.inv_module_wp.length!==n)
    formData.inv_module_wp=new Array(n).fill('');
  const dc=formData.dc_capacity_kw||0;
  const invKwp=dc>0&&n>0?dc/n:0;
  const dcPerf=calcDCPerf(n);

  let rows='';
  for(let i=0;i<n;i++){
    const s=strs[i]||0;
    const gen=formData.inv_gen[i]||0;
    const p=dcPerf[i];
    const sy=p.dc>0?(gen/p.dc).toFixed(2):'—';
    const perStr=s>0?(gen/s).toFixed(1):'—';
    const isZero=gen===0;
    const invNote=(formData._fieldNotes||{})['inv_'+i]||'';
    const rowCls=invNote?' inv-row-worst':'';
    const scVal=formData.inv_strings_count[i];
    const cufHtml=p.dcCuf>0?p.dcCuf+'%':'—';
    rows+=`
      <div class="inv-row${rowCls}" id="invRow${i}" style="${invNote?'border:1.5px solid var(--red-border);border-radius:6px 6px 0 0;':''}">
        <div class="inv-num${isZero?' err':''}">${i+1}</div>
        <!-- phone-only captions: the header row is hidden there, so three bare
             boxes (1758 / 26 / 550) would otherwise be unlabelled -->
        <span class="inv-ilabel" data-for="kwh">kWh</span>
        <span class="inv-ilabel" data-for="str">Strings</span>
        <span class="inv-ilabel" data-for="wp">Module Wp</span>
        <input type="number" inputmode="decimal" value="${gen||''}" placeholder="Enter kWh"
          class="${isZero?'input-err':''}" style="font-size:12px;padding:6px 8px"
          onchange="onInvGen(${i},this.value)">
        <div class="inv-sy" id="s2sy${i}">${sy}</div>
        <div class="inv-per-str" id="s2ps${i}">${perStr}</div>
        <input type="number" inputmode="numeric" min="1" max="30" id="s2sc${i}" value="${scVal||''}" placeholder="Strings"
          style="font-size:11px;padding:5px 4px;text-align:center"
          onchange="onStringCount(${i},this.value)">
        <input type="number" inputmode="numeric" min="${VAL_MIN_WP}" max="${VAL_MAX_WP}" step="1" id="s2wp${i}" value="${formData.inv_module_wp[i]||''}" placeholder="Wp"
          class="${kwPerString(formData.inv_module_wp[i])>0?'':'input-err'}"
          style="font-size:11px;padding:5px 4px;text-align:center"
          onchange="onModuleWp(${i},this.value)">
        <div class="inv-dc-cap" id="s2dc${i}">${p.dc>0?p.dc+' kW':'—'}</div>
        <div class="inv-dc-cuf" id="s2cuf${i}">${cufHtml}</div>
        <!-- mobile stats strip -->
        <div class="inv-stats-row" style="display:none" id="s2mob${i}">
          <div class="inv-stat-item"><span class="inv-stat-label">kWh/kWp</span><span class="inv-stat-value" id="s2mob_sy${i}">${sy}</span></div>
          <div class="inv-stat-item"><span class="inv-stat-label">kWh/str</span><span class="inv-stat-value" style="color:var(--gray)">${perStr}</span></div>
          <div class="inv-stat-item"><span class="inv-stat-label">kW/str</span><span class="inv-stat-value" id="s2mob_kws${i}">${kwStrText(invModuleWp(i))}</span></div>
          <div class="inv-stat-item"><span class="inv-stat-label">DC kW</span><span class="inv-stat-value" style="color:var(--blue)" id="s2mob_dc${i}">${p.dc>0?p.dc:'—'}</span></div>
          <div class="inv-stat-item"><span class="inv-stat-label">DC CUF%</span><span class="inv-stat-value" style="color:var(--green-dark)" id="s2mob_cuf${i}">${p.dcCuf>0?p.dcCuf+'%':'—'}</span></div>
        </div>
      </div>
      ${invNote?`<div style="background:var(--red-light);border:1.5px solid var(--red-border);border-top:none;border-radius:0 0 6px 6px;padding:5px 10px;font-size:11px;color:var(--red);font-weight:600;margin-bottom:4px">❌ ${escHtml(invNote)}</div>`:''}`;
  }
  const total=formData.inv_gen.reduce((a,b)=>a+(+b||0),0);
  formData.total_gen_kwh=+total.toFixed(2);
  const zeroInvs=formData.inv_gen.map((v,i)=>v===0?i+1:null).filter(v=>v!==null);

  // Modules cleaned rows
  let modRows='';
  for(let i=0;i<n;i++){
    const mc=formData.inv_modules_cleaned[i]||{cleaned:'',total:''};
    modRows+=`
      <div style="font-size:11px;font-weight:600;color:var(--blue)">${i+1}</div>
      <input type="number" inputmode="numeric" value="${mc.cleaned||''}" placeholder="0"
        style="font-size:11px;padding:5px 7px" onchange="onModCleaned(${i},'cleaned',this.value)">
      <input type="number" inputmode="numeric" value="${mc.total||''}" placeholder="0"
        style="font-size:11px;padding:5px 7px" onchange="onModCleaned(${i},'total',this.value)">`;
  }

  el.innerHTML=`
    <div class="card">
      <div class="flex-between" style="margin-bottom:6px">
        <div class="card-title" style="margin-bottom:0">Inverter readings</div>
        <span class="text-hint">${invKwp>0?`${invKwp.toFixed(1)} kWp/inv`:''}</span>
      </div>
      <div class="inv-table-wrap">
        <div class="inv-table">
          <div class="inv-row inv-row-header">
            <div class="inv-header">#</div>
            <div class="inv-header">kWh</div>
            <div class="inv-header" style="text-align:right">kWh/kWp</div>
            <div class="inv-header" style="text-align:right">kWh/str</div>
            <div class="inv-header" style="text-align:center">Strings</div>
            <div class="inv-header" style="text-align:center">Module Wp</div>
            <div class="inv-header" style="text-align:right">DC kW</div>
            <div class="inv-header" style="text-align:right">DC CUF%</div>
          </div>
          ${rows}
        </div>
      </div>
    </div>
    <div class="auto-calc">
      <div class="auto-calc-label">Total generation</div>
      <div class="auto-calc-value" id="s2Total">${total.toFixed(1)} kWh</div>
    </div>
    ${zeroInvs.length>0?`<div class="error-box">INV-${zeroInvs.join(', INV-')} shows zero kWh — verify before proceeding</div>`:''}
    <div class="card">
      <div class="card-title">Modules cleaned today (optional)</div>
      <div class="mod-grid">
        <div class="mod-header">#</div>
        <div class="mod-header">Cleaned</div>
        <div class="mod-header">Total</div>
        ${modRows}
      </div>
    </div>
  `;
}
function onInvGen(idx,val){
  formData.inv_gen[idx]=parseFloat(val)||0;
  const total=formData.inv_gen.reduce((a,b)=>a+(+b||0),0);
  formData.total_gen_kwh=+total.toFixed(2);
  const totalEl=document.getElementById('s2Total');
  if(totalEl)totalEl.textContent=(+total.toFixed(2))+' kWh';
  const strs=formData.strings_per_inv||[];
  const s=strs[idx]||0;
  const gen=formData.inv_gen[idx];
  const _sc=parseFloat((formData.inv_strings_count||[])[idx])||0;
  const _perInvDc=_sc>0?+(_sc*kwPerString(invModuleWp(idx))).toFixed(2):0;
  const syEl=document.getElementById('s2sy'+idx);
  if(syEl)syEl.textContent=_perInvDc>0?(gen/_perInvDc).toFixed(2):'—';
  const psEl=document.getElementById('s2ps'+idx);
  if(psEl)psEl.textContent=s>0?(gen/s).toFixed(1):'—';
  updateDCPerfDisplay(formData.inverter_count||1);
}
// Module wattage for one inverter. A blank or out-of-range box stays as the
// engineer left it — it is not quietly rewritten to a default. Screen 2 will not
// advance until every inverter has one, so the gap is caught rather than guessed.
function onModuleWp(idx,val){
  if(!Array.isArray(formData.inv_module_wp))formData.inv_module_wp=[];
  const v=parseFloat(val);
  formData.inv_module_wp[idx]=(Number.isFinite(v)&&v>=VAL_MIN_WP&&v<=VAL_MAX_WP)?v:'';
  const inp=document.getElementById('s2wp'+idx);
  if(inp)inp.classList.toggle('input-err',!(kwPerString(formData.inv_module_wp[idx])>0));
  const kws=document.getElementById('s2mob_kws'+idx);
  if(kws)kws.textContent=kwStrText(formData.inv_module_wp[idx]);
  updateDCPerfDisplay(formData.inverter_count||1);
}
// kW per string for display: em dash until there is a wattage to compute it from.
function kwStrText(wp){const k=kwPerString(wp);return k>0?k.toFixed(2):'\u2014';}
function onModCleaned(idx,field,val){
  if(!formData.inv_modules_cleaned[idx])formData.inv_modules_cleaned[idx]={cleaned:'',total:''};
  formData.inv_modules_cleaned[idx][field]=val;
}

// SCREEN 3: PERFORMANCE
// POA drives PR. Left blank it used to pass silently with PR 0, which is how a
// third of reports ended up with no PR at all. Blank is still allowed — the
// pyranometer does fail — but it now has to be explained.
const POA_MISSING_REASONS=[
  'Pyranometer faulty',
  'Pyranometer not installed',
  'SCADA not working',
  'Reading not taken',
  'Other'
];
function onPoaChange(v){
  formData.poa_kwh_m2=parseFloat(v)||0;
  if(formData.poa_kwh_m2>0){formData.poa_missing_reason='';}
  recalcPerformance();
  buildScreen3();
}
function onPoaReason(v){
  formData.poa_missing_reason=(v==='Other')?'Other: ':v;
  buildScreen3();
}
function onPoaReasonText(v){
  formData.poa_missing_reason='Other: '+(v||'');
}
function buildScreen3(){
  const el=document.getElementById('screen3');
  recalcPerformance();
  const dcCuf=formData.dc_cuf_pct,acCuf=formData.ac_cuf_pct,pr=formData.pr_pct;
  const prWarning=pr>0&&pr<70;
  const poaMissing=!(parseFloat(formData.poa_kwh_m2)>0);
  const poaReason=formData.poa_missing_reason||'';
  const poaOther=/^Other:/.test(poaReason);
  el.innerHTML=`
    <div class="card">
      <div class="card-title">Irradiation data</div>
      <div class="grid-2">
        <div><label>Peak radiation (W/m²)</label>
          <input type="number" inputmode="decimal" value="${formData.peak_radiation_wm2||''}" placeholder="0"
            id="s3rad" onchange="formData.peak_radiation_wm2=parseFloat(this.value)||0">
          <div class="text-hint">Din ka sabse tez reading &middot; aam taur pe 700&ndash;1000</div>
        </div>
        <div><label>POA irradiation (kWh/m²)</label>
          <input type="number" inputmode="decimal" value="${formData.poa_kwh_m2||''}" placeholder="0"
            id="s3poa" class="${poaMissing?'input-err':''}" onchange="onPoaChange(this.value)">
          <div class="text-hint">Pure din ki dhoop ka total &middot; aam taur pe 4&ndash;7</div>
        </div>
      </div>
      ${poaMissing?`
      <div style="margin-top:8px">
        <label>POA khaali hai &mdash; kyun? <span style="color:var(--red)">*</span></label>
        <select id="s3poaReason" onchange="onPoaReason(this.value)" style="width:100%">
          <option value=""${!poaReason?' selected':''}>Reason chuno</option>
          ${POA_MISSING_REASONS.map(r=>`<option value="${r}"${(r==='Other'?poaOther:poaReason===r)?' selected':''}>${r}</option>`).join('')}
        </select>
        ${poaOther?`<input type="text" placeholder="Reason likho" value="${escHtml(formData.poa_missing_reason.replace(/^Other:\s*/,''))}"
          style="margin-top:6px" onchange="onPoaReasonText(this.value)">`:''}
        <div class="text-hint" style="margin-top:4px">POA ke bina PR nikal hi nahi sakta, 0% hi rahega.</div>
      </div>`:''}
      <div style="margin-top:6px"><label>Peak power (kWh)</label>
        <input type="number" inputmode="decimal" value="${formData.peak_power_kwh||''}" placeholder="0"
          onchange="formData.peak_power_kwh=parseFloat(this.value)||0">
      </div>
    </div>
    <div class="grid-3">
      <div class="auto-calc"><div class="auto-calc-label">DC CUF</div><div class="auto-calc-value" id="s3dcCuf">${dcCuf.toFixed(2)}%</div></div>
      <div class="auto-calc"><div class="auto-calc-label">AC CUF</div><div class="auto-calc-value" id="s3acCuf">${acCuf.toFixed(2)}%</div></div>
      <div class="auto-calc"><div class="auto-calc-label">PR</div><div class="auto-calc-value" id="s3pr">${pr.toFixed(2)}%</div></div>
    </div>
    ${prWarning?`<div class="warning-box">PR ${pr.toFixed(1)}% seems low</div>`:''}
  `;
}
function recalcPerformance(){
  const total=formData.total_gen_kwh||0;
  const dc=formData.dc_capacity_kw||0;
  const ac=formData.ac_capacity_kw||0;
  const poa=formData.poa_kwh_m2||0;
  formData.dc_cuf_pct=dc>0?+((total/(dc*24))*100).toFixed(2):0;
  formData.ac_cuf_pct=ac>0?+((total/(ac*24))*100).toFixed(2):0;
  formData.pr_pct=poa>0&&dc>0?+((total/(poa*dc))*100).toFixed(2):0;
}
function updatePerfDisplay(){
  const dcEl=document.getElementById('s3dcCuf');
  const acEl=document.getElementById('s3acCuf');
  const prEl=document.getElementById('s3pr');
  if(dcEl)dcEl.textContent=formData.dc_cuf_pct.toFixed(2)+'%';
  if(acEl)acEl.textContent=formData.ac_cuf_pct.toFixed(2)+'%';
  if(prEl)prEl.textContent=formData.pr_pct.toFixed(2)+'%';
}

// SCREEN 4: GRID & PLANT OUTAGE
// Engineers read a clock, not a 24-hour string: on a phone 07:40 and 19:40
// look the same and get picked wrong. Times are still STORED as "HH:MM" in 24
// hours -- calcMins, the sheet sync and the database all depend on that -- only
// what is shown and what is tapped changes.
function to12h(hhmm){
  if(!hhmm)return '';
  const p=String(hhmm).split(':'), h=parseInt(p[0],10), m=parseInt(p[1],10);
  if(!Number.isFinite(h)||!Number.isFinite(m))return hhmm;
  return `${h%12===0?12:h%12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;
}
// Two taps, and nothing to work out. The hour list is written the way a clock
// is read -- "7 AM", "7 PM" -- so AM/PM is never a separate decision; picking
// the wrong half of the day was the whole problem. Minutes step by 5, and a
// value already recorded off that grid keeps its own option instead of being
// snapped to the nearest one.
function hourLabel(H){
  return `${H%12===0?12:H%12} ${H<12?'AM':'PM'}`;
}
// Grid outage is limited to generating hours. The limit is applied by leaving
// the other hours out of the list rather than by rejecting them afterwards:
// there is then nothing to get wrong and no error to read. A time already
// recorded outside the window keeps its own option so an old draft is shown as
// it was saved rather than silently moved.
const GRID_HOUR_FROM=8, GRID_HOUR_TO=18;   // 8 AM to 6 PM
function timePicker(kind,idx,field,val){
  const bound=kind==='grid';
  const p=String(val||'').split(':');
  const curH=Number.isFinite(parseInt(p[0],10))?parseInt(p[0],10):null;
  const curM=p[1]?String(parseInt(p[1],10)).padStart(2,'0'):'';
  let hours=Array.from({length:24},(_,H)=>H);
  if(bound){
    hours=hours.filter(H=>H>=GRID_HOUR_FROM&&H<=GRID_HOUR_TO);
    if(curH!==null&&hours.indexOf(curH)<0)hours=hours.concat([curH]).sort((a,b)=>a-b);
  }
  const hOpts=['<option value="">-- ghanta --</option>'].concat(
    hours.map(H=>`<option value="${H}"${curH===H?' selected':''}>${hourLabel(H)}</option>`)).join('');
  let mins=Array.from({length:12},(_,k)=>String(k*5).padStart(2,'0'));
  // 6 PM is the edge of the window, so nothing past 6:00 PM on that hour
  if(bound&&curH===GRID_HOUR_TO)mins=['00'];
  if(curM&&mins.indexOf(curM)<0)mins=mins.concat([curM]).sort();
  const mOpts=['<option value="">-- min --</option>'].concat(
    mins.map(m=>`<option value="${m}"${curM===m?' selected':''}>${m} min</option>`)).join('');
  const on=part=>`onchange="setOutageTime('${kind}',${idx},'${field}','${part}',this.value)"`;
  return `<div class="time-pick">
      <select ${on('h')}>${hOpts}</select>
      <select ${on('m')}>${mOpts}</select>
    </div>`;
}
function setOutageTime(kind,idx,field,part,val){
  const list=kind==='grid'?formData.grid_outage_details:formData.plant_outage_details;
  const o=(list||[])[idx]; if(!o)return;
  const p=String(o[field]||'').split(':');
  let H=Number.isFinite(parseInt(p[0],10))?parseInt(p[0],10):null;
  let M=p[1]?parseInt(p[1],10):0;
  if(part==='h')H=val===''?null:parseInt(val,10);
  if(part==='m')M=val===''?0:parseInt(val,10);
  if(kind==='grid'&&H===GRID_HOUR_TO)M=0;
  // The hour alone is a usable time; minutes default to the top of the hour.
  o[field]=(H===null||!Number.isFinite(H))?'':`${String(H).padStart(2,'0')}:${String(M||0).padStart(2,'0')}`;
  buildScreen4();
}
// WTI/OTI peak time only ever falls in the 12-2 PM window, so the whole list
// fits in one dropdown. A 24-hour box made engineers guess whether the peak was
// 13:30 or 1:30; here there is nothing to convert.
function peakTimePicker(field){
  const cur=formData[field]||'';
  let slots=[];
  for(let H=12;H<=14;H++)for(let M=0;M<60;M+=15){
    if(H===14&&M>0)break;
    slots.push(`${String(H).padStart(2,'0')}:${String(M).padStart(2,'0')}`);
  }
  if(cur&&slots.indexOf(cur)<0)slots=slots.concat([cur]).sort();
  const opts=['<option value="">-- time --</option>'].concat(
    slots.map(t=>`<option value="${t}"${cur===t?' selected':''}>${to12h(t)}</option>`)).join('');
  return `<select style="font-size:14px;font-weight:600;text-align:center;padding:9px 4px"
      onchange="formData.${field}=this.value">${opts}</select>`;
}
function calcMins(from,to){
  if(!from||!to)return 0;
  const [fh,fm]=from.split(':').map(Number);
  const [th,tm]=to.split(':').map(Number);
  const mins=(th*60+tm)-(fh*60+fm);
  return mins>0?mins:0;
}
function buildScreen4(){
  const el=document.getElementById('screen4');
  const gridDetails=formData.grid_outage_details||[];
  const plantDetails=formData.plant_outage_details||[];
  const gridReasons=appSettings.grid_outage_reasons||DEFAULT_GRID_REASONS;
  const faultCodes=appSettings.plant_fault_codes||DEFAULT_FAULT_CODES;

  // Total outage mins
  const totalGridMins=gridDetails.reduce((a,o)=>a+calcMins(o.from,o.to),0);
  const totalPlantMins=plantDetails.reduce((a,o)=>a+calcMins(o.from,o.to),0);

  function gridOutageBlock(o,i){
    const mins=calcMins(o.from,o.to);
    const reasonOpts=gridReasons.map(r=>`<option value="${r}"${o.reason===r?' selected':''}>${r}</option>`).join('');
    return `<div class="outage-block">
      <div class="flex-between" style="margin-bottom:6px">
        <span style="font-size:11px;font-weight:600">Outage ${i+1}</span>
        <div style="display:flex;align-items:center;gap:8px">
          ${mins>0?`<span class="outage-mins">${mins} min</span>`:''}
          <span style="font-size:10px;color:var(--red);cursor:pointer" onclick="removeGridOutage(${i})">Remove</span>
        </div>
      </div>
      <div style="margin-bottom:6px">
        <label>Kab se (From)</label>${timePicker('grid',i,'from',o.from||'')}
      </div>
      <div style="margin-bottom:6px">
        <label>Kab tak (To)</label>${timePicker('grid',i,'to',o.to||'')}
      </div>
      <div style="margin-bottom:4px">
        <label>Reason</label>
        <select onchange="formData.grid_outage_details[${i}].reason=this.value;buildScreen4()">
          <option value="">Select reason</option>${reasonOpts}
        </select>
      </div>
      ${o.reason==='Others'?`<div><label>Specify</label><input type="text" value="${o.reason_other||''}" placeholder="Describe reason" onchange="formData.grid_outage_details[${i}].reason_other=this.value"></div>`:''}
    </div>`;
  }

  function plantOutageBlock(o,i){
    const mins=calcMins(o.from,o.to);
    const faultOpts=faultCodes.map(f=>`<option value="${f}"${o.fault_code===f?' selected':''}>${f}</option>`).join('');
    return `<div class="outage-block">
      <div class="flex-between" style="margin-bottom:6px">
        <span style="font-size:11px;font-weight:600">Outage ${i+1}</span>
        <div style="display:flex;align-items:center;gap:8px">
          ${mins>0?`<span class="outage-mins">${mins} min</span>`:''}
          <span style="font-size:10px;color:var(--red);cursor:pointer" onclick="removePlantOutage(${i})">Remove</span>
        </div>
      </div>
      <div style="margin-bottom:6px">
        <label>Kab se (From)</label>${timePicker('plant',i,'from',o.from||'')}
      </div>
      <div style="margin-bottom:6px">
        <label>Kab tak (To)</label>${timePicker('plant',i,'to',o.to||'')}
      </div>
      <div style="margin-bottom:4px">
        <label>Fault code</label>
        <select onchange="formData.plant_outage_details[${i}].fault_code=this.value;buildScreen4()">
          <option value="">Select fault</option>${faultOpts}
        </select>
      </div>
      <div><label>Sub-fault / detail (optional)</label>
        <input type="text" value="${o.sub_fault||''}" placeholder="e.g. Inverter 3, Phase A" onchange="formData.plant_outage_details[${i}].sub_fault=this.value">
      </div>
    </div>`;
  }

  el.innerHTML=`
    <div class="card">
      <div style="font-size:12px;font-weight:700;color:var(--text)">Grid Outage</div>
      <div class="text-hint" style="margin-bottom:2px">Supply disruption from DISCOM today?</div>
      <div class="yn-group">
        <button class="yn-btn yn-btn-yes${formData.grid_outage?' yn-active':''}" onclick="if(!formData.grid_outage)toggleGridOutage()">YES</button>
        <button class="yn-btn yn-btn-no${!formData.grid_outage?' yn-active':''}" onclick="if(formData.grid_outage)toggleGridOutage()">NO</button>
      </div>
      ${formData.grid_outage?`
        <div style="margin-top:10px">
          ${gridDetails.map((o,i)=>gridOutageBlock(o,i)).join('')}
          ${totalGridMins>0?`<div style="text-align:right;margin-bottom:4px"><span class="badge badge-blue">Total: ${totalGridMins} min</span></div>`:''}
          <button class="btn-dashed" onclick="addGridOutage()">+ Add outage window</button>
        </div>`:''}
    </div>
    <div class="card">
      <div style="font-size:12px;font-weight:700;color:var(--text)">Plant Fault / Outage</div>
      <div class="text-hint" style="margin-bottom:2px">Any equipment failure or fault today?</div>
      <div class="yn-group">
        <button class="yn-btn yn-btn-yes${formData.plant_outage?' yn-active':''}" onclick="if(!formData.plant_outage)togglePlantOutage()">YES</button>
        <button class="yn-btn yn-btn-no${!formData.plant_outage?' yn-active':''}" onclick="if(formData.plant_outage)togglePlantOutage()">NO</button>
      </div>
      ${formData.plant_outage?`
        <div style="margin-top:10px">
          ${plantDetails.map((o,i)=>plantOutageBlock(o,i)).join('')}
          ${totalPlantMins>0?`<div style="text-align:right;margin-bottom:4px"><span class="badge badge-red">Total: ${totalPlantMins} min</span></div>`:''}
          <button class="btn-dashed" onclick="addPlantOutage()">+ Add fault window</button>
        </div>`:''}
    </div>
  `;
}
function toggleGridOutage(){
  formData.grid_outage=!formData.grid_outage;
  if(formData.grid_outage&&formData.grid_outage_details.length===0)
    formData.grid_outage_details=[{from:'',to:'',reason:'',reason_other:''}];
  buildScreen4();
}
function togglePlantOutage(){
  formData.plant_outage=!formData.plant_outage;
  if(formData.plant_outage&&formData.plant_outage_details.length===0)
    formData.plant_outage_details=[{from:'',to:'',fault_code:'',sub_fault:''}];
  buildScreen4();
}
function addGridOutage(){formData.grid_outage_details.push({from:'',to:'',reason:'',reason_other:''});buildScreen4();}
function removeGridOutage(i){formData.grid_outage_details.splice(i,1);buildScreen4();}
function addPlantOutage(){formData.plant_outage_details.push({from:'',to:'',fault_code:'',sub_fault:''});buildScreen4();}
function removePlantOutage(i){formData.plant_outage_details.splice(i,1);buildScreen4();}
// SCREEN 5: TRANSFORMER
function buildScreen5(){
  const el=document.getElementById('screen5');
  function tempColor(v){return v>85?'red':v>=75?'amber':'green';}
  const wti=formData.wti_c||0;
  const oti=formData.oti_c||0;
  const mogOpts=MOG_OPTIONS.map(o=>`<option value="${o}"${formData.mog_level===o?' selected':''}>${o}</option>`).join('');
  // Cameras: the engineer enters the total and how many work; the shortfall is
  // the remainder, never typed, same as the grass rows on screen 6.
  const _cam=camCounts();
  const mogDangerOpts=['Critical','Low'];
  el.innerHTML=`
    <div class="card">
      <div style="font-size:12px;font-weight:700;color:var(--text)">Transformer Temperature</div>
      <div class="text-hint" style="margin-bottom:4px">Dopahar 12 se 2 ke beech ki sabse zyada reading</div>
      <div class="equip-card-grid">
        <div class="equip-card">
          <div class="equip-card-label">WTI (Winding)</div>
          <input type="number" inputmode="decimal" value="${formData.wti_c||''}" placeholder="—"
            onchange="formData.wti_c=parseFloat(this.value)||0;updateWTIDisplay()">
          <div class="equip-card-unit" id="wtiStatus">${wti>0?(wti>85?'⚠ HIGH':wti>=75?'WARM':'OK'):''}</div>
        </div>
        <div class="equip-card">
          <div class="equip-card-label">OTI (Oil)</div>
          <input type="number" inputmode="decimal" value="${formData.oti_c||''}" placeholder="—"
            onchange="formData.oti_c=parseFloat(this.value)||0;updateOTIDisplay()">
          <div class="equip-card-unit" id="otiStatus">${oti>0?(oti>85?'⚠ HIGH':oti>=75?'WARM':'OK'):''}</div>
        </div>
        <div class="equip-card">
          <div class="equip-card-label">WTI Peak Time</div>
          ${peakTimePicker('wti_peak_time')}
          <div class="equip-card-unit">dopahar 12 se 2</div>
        </div>
        <div class="equip-card">
          <div class="equip-card-label">OTI Peak Time</div>
          ${peakTimePicker('oti_peak_time')}
          <div class="equip-card-unit">dopahar 12 se 2</div>
        </div>
      </div>
      ${wti>85?`<div class="warning-box" style="margin-top:8px">WTI ${wti}°C exceeds 85°C — flagged for review</div>`:''}
    </div>
    <div class="card">
      <div style="font-size:12px;font-weight:700;color:var(--text)">MOG Oil Level</div>
      <div class="mog-grid">
        ${MOG_OPTIONS.map(o=>`<div class="mog-opt${formData.mog_level===o?' mog-selected':''}${mogDangerOpts.includes(o)?' mog-danger':''}" onclick="formData.mog_level='${o}';buildScreen5()">${o}</div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div style="font-size:12px;font-weight:700;color:var(--text)">Silica Gel Colour</div>
      <div class="text-hint" style="margin-bottom:2px">Current colour of transformer silica gel beads</div>
      <div class="silica-group">
        <button class="silica-pill${formData.silica_gel==='Blue'?' silica-blue-active':''}" onclick="formData.silica_gel='Blue';buildScreen5()">🔵 Blue (Active)</button>
        <button class="silica-pill${formData.silica_gel==='Orange'?' silica-orange-active':''}" onclick="formData.silica_gel='Orange';buildScreen5()">🟠 Orange (Replace)</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">CCTV cameras</div>
      <div class="grid-pair">
        <div><label>Total camera <span style="color:var(--red)">*</span></label>
          <input type="number" inputmode="numeric" min="0" id="s5cTot" value="${formData.cameras_total!=null?formData.cameras_total:''}" placeholder="0"
            class="${_cam.hasTot?'':'input-err'}" oninput="onCameras('total',this.value)">
        </div>
        <div><label>Chalu <span style="color:var(--red)">*</span></label>
          <input type="number" inputmode="numeric" min="0" id="s5cWrk" value="${formData.cameras_working!=null?formData.cameras_working:''}" placeholder="0"
            class="${formData.cameras_working!=null?'':'input-err'}" oninput="onCameras('working',this.value)">
        </div>
        <div><label>Band</label>
          <input type="number" id="s5cDown" value="${_cam.hasTot?_cam.down:''}" placeholder="—" disabled
            style="background:var(--bg2,#f8f7f5);color:var(--text-muted)">
        </div>
      </div>
      <div id="s5cNote">${camNoteHtml(_cam)}</div>
    </div>
  `;
}
function updateWTIDisplay(){
  const v=formData.wti_c||0;
  function tempColor(x){return x>85?'red':x>=75?'amber':'green';}
  const bar=document.getElementById('wtiBar');
  const status=document.getElementById('wtiStatus');
  if(bar){bar.className=`level-fill ${tempColor(v)}`;bar.style.width=`${Math.min(v,120)/1.2}%`;}
  if(status)status.textContent=v>0?tempColor(v).toUpperCase():'';
}
function updateOTIDisplay(){
  const v=formData.oti_c||0;
  function tempColor(x){return x>85?'red':x>=75?'amber':'green';}
  const bar=document.getElementById('otiBar');
  const status=document.getElementById('otiStatus');
  if(bar){bar.className=`level-fill ${tempColor(v)}`;bar.style.width=`${Math.min(v,120)/1.2}%`;}
  if(status)status.textContent=v>0?tempColor(v).toUpperCase():'';
}

// SCREEN 6: CLEANING
function buildScreen6(){
  const el=document.getElementById('screen6');
  const day=new Date(formData.report_date).getDate();
  const month=new Date(formData.report_date).getMonth();
  const year=new Date(formData.report_date).getFullYear();
  function cycleState(s,e){if(day>=s&&day<=e)return 'active';if(day>e)return 'past';return 'future';}
  function dateRange(s,e){
    const sd=new Date(year,month,s),ed=new Date(year,month,e);
    return `${sd.toLocaleDateString('en-IN',{day:'numeric',month:'short'})} – ${ed.toLocaleDateString('en-IN',{day:'numeric',month:'short'})}`;
  }
  const cycles=[
    {n:1,start:1,end:10,statusKey:'cleaning_c1_status',tdsKey:'cleaning_c1_tds'},
    {n:2,start:11,end:20,statusKey:'cleaning_c2_status',tdsKey:'cleaning_c2_tds'},
    {n:3,start:21,end:31,statusKey:'cleaning_c3_status',tdsKey:'cleaning_c3_tds'}
  ];
  const statuses=['not-started','in-progress','partial','complete'];
  const statusLabels={'not-started':'Not Started','in-progress':'In Progress','partial':'Partial','complete':'Complete'};
  let html='<div class="card"><div class="card-title">Module cleaning cycles</div>';
  cycles.forEach(c=>{
    const state=cycleState(c.start,c.end);
    const curStatus=formData[c.statusKey]||'not-started';
    const isLocked=state==='future'||(curStatus==='complete'&&isEngineer());
    let badgeCls='badge-gray';
    if(state==='active')badgeCls='badge-blue';
    if(curStatus==='complete')badgeCls='badge-green';
    if(curStatus==='partial')badgeCls='badge-yellow';
    html+=`<div class="cycle-block${isLocked?' locked':''}">
      <div class="flex-between" style="margin-bottom:6px">
        <div><div style="font-size:12px;font-weight:700">Cycle ${c.n}</div>
          <div class="text-hint">Days ${c.start}–${c.end} · ${dateRange(c.start,c.end)}</div></div>
        <span class="badge ${badgeCls}">${state==='future'?'Locked':statusLabels[curStatus]}</span>
      </div>`;
    if(state==='active'&&!isLocked){
      html+=`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">`;
      statuses.forEach(s=>{html+=`<div class="status-pill ${s}${curStatus===s?' selected':''}" onclick="setCycleStatus('${c.statusKey}',this,'${s}')">${statusLabels[s]}</div>`;});
      html+=`</div><label>TDS (ppm)</label><input type="number" inputmode="decimal" value="${formData[c.tdsKey]||''}" placeholder="TDS value" onchange="formData['${c.tdsKey}']=parseFloat(this.value)||0">`;
    } else if(state==='future'){
      html+=`<div class="text-hint">Available from ${new Date(year,month,c.start).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</div>`;
    }
    html+=`</div>`;
  });
  html+='</div>';
  html+=`<div class="card">
    <div class="card-title">Total module cleaning (site-wide)</div>
    <div class="grid-2">
      <div><label>Modules cleaned today</label>
        <input type="number" inputmode="numeric" value="${formData.modules_cleaned_today||''}" placeholder="0"
          onchange="formData.modules_cleaned_today=parseInt(this.value)||null">
      </div>
      <div><label>Total modules on site</label>
        <input type="number" inputmode="numeric" value="${formData.modules_total||''}" placeholder="0"
          onchange="formData.modules_total=parseInt(this.value)||null">
      </div>
    </div>
  </div>`;
  // Grass between the module rows. Counted in rows, not modules: site_config has
  // no row count, so the total is entered. Uncleaned is the remainder, never
  // typed — two figures that have to agree are two chances to miscount.
  const _grs=grassCounts();
  html+=`<div class="card">
    <div class="card-title">Grass cutting</div>
    <div class="grid-pair">
      <div><label>Total row <span style="color:var(--red)">*</span></label>
        <input type="number" inputmode="numeric" min="0" id="s6gTot" value="${formData.grass_rows_total!=null?formData.grass_rows_total:''}" placeholder="0"
          class="${_grs.tot>0?'':'input-err'}" oninput="onGrassRows('total',this.value)">
      </div>
      <div><label>Saaf hui <span style="color:var(--red)">*</span></label>
        <input type="number" inputmode="numeric" min="0" id="s6gCln" value="${formData.grass_rows_cleaned!=null?formData.grass_rows_cleaned:''}" placeholder="0"
          class="${formData.grass_rows_cleaned!=null?'':'input-err'}" oninput="onGrassRows('cleaned',this.value)">
      </div>
      <div><label>Baaki</label>
        <input type="number" id="s6gUn" value="${_grs.tot>0?_grs.un:''}" placeholder="—" disabled
          style="background:var(--bg2,#f8f7f5);color:var(--text-muted)">
      </div>
    </div>
    <div id="s6gNote">${grassNoteHtml(_grs)}</div>
  </div>`;
  el.innerHTML=html;
}
// Cameras and grass rows: the engineer types the total and the done count, and
// the remainder appears as they type. These update the derived box in place
// rather than calling buildScreen5/6 — a rebuild replaces the innerHTML and
// would pull focus out of the field mid-keystroke, which is why these used to
// wait for onchange (i.e. for the engineer to tap somewhere else first).
function camCounts(){
  const t=parseInt(formData.cameras_total,10), w=parseInt(formData.cameras_working,10);
  const hasTot=Number.isFinite(t)&&t>=0;      // 0 is an answer; blank is not
  const tot=hasTot?t:0;
  const wrk=Number.isFinite(w)&&w>0?w:0;
  const down=hasTot?Math.max(tot-wrk,0):0;
  formData.cameras_not_working=hasTot?down:null;
  return{tot,wrk,down,hasTot,over:hasTot&&wrk>tot};
}
function camNoteHtml(c){
  if(c.over)return`<div class="warning-box" style="margin-top:8px">${c.wrk} chalu bataye hain par total ${c.tot} hi hain. Number check karo.</div>`;
  if(c.hasTot&&c.down>0)return`<div class="warning-box" style="margin-top:8px">${c.down} camera band hai${c.down>1?'n':''} &mdash; ticket pehle se nahi hai to bana do.</div>`;
  return'';
}
function onCameras(which,val){
  const v=parseInt(val,10);
  formData['cameras_'+which]=(Number.isFinite(v)&&v>=0)?v:null;
  const c=camCounts();
  const d=document.getElementById('s5cDown'); if(d)d.value=c.hasTot?c.down:'';
  const t=document.getElementById('s5cTot'); if(t)t.classList.toggle('input-err',!c.hasTot);
  const w=document.getElementById('s5cWrk'); if(w)w.classList.toggle('input-err',formData.cameras_working==null);
  const n=document.getElementById('s5cNote'); if(n)n.innerHTML=camNoteHtml(c);
}
function grassCounts(){
  const t=parseInt(formData.grass_rows_total,10), c=parseInt(formData.grass_rows_cleaned,10);
  const tot=Number.isFinite(t)&&t>0?t:0;
  const cln=Number.isFinite(c)&&c>0?c:0;
  const un=tot>0?Math.max(tot-cln,0):0;
  formData.grass_rows_uncleaned=tot>0?un:null;
  return{tot,cln,un,over:tot>0&&cln>tot};
}
function grassNoteHtml(g){
  if(g.over)return`<div class="warning-box" style="margin-top:8px">${g.cln} row saaf batai hain par total ${g.tot} hi hain. Number check karo.</div>`;
  if(g.tot>0)return`<div class="auto-calc" style="margin-top:8px">
      <div class="auto-calc-label">Ho gaya</div>
      <div class="auto-calc-value">${g.tot} me se ${g.cln} row &middot; ${Math.round(g.cln/g.tot*100)}%</div>
    </div>`;
  return'';
}
function onGrassRows(which,val){
  const v=parseInt(val,10);
  formData['grass_rows_'+which]=(Number.isFinite(v)&&v>=0)?v:null;
  const g=grassCounts();
  const u=document.getElementById('s6gUn'); if(u)u.value=g.tot>0?g.un:'';
  const t=document.getElementById('s6gTot'); if(t)t.classList.toggle('input-err',!(g.tot>0));
  const c=document.getElementById('s6gCln'); if(c)c.classList.toggle('input-err',formData.grass_rows_cleaned==null);
  const n=document.getElementById('s6gNote'); if(n)n.innerHTML=grassNoteHtml(g);
}
function setCycleStatus(key,elem,status){formData[key]=status;buildScreen6();}

// SCREEN 7: WEATHER & ACTIVITY
function buildScreen7(){
  const el=document.getElementById('screen7');
  const weathers=['Sunny','Partly cloudy','Cloudy','Hazy','Dust storm'];
  el.innerHTML=`
    <div class="card">
      <div class="card-title">Weather condition</div>
      <div class="weather-pills">
        ${weathers.map(w=>`<div class="weather-pill${formData.weather===w?' selected':''}" onclick="formData.weather='${w}';buildScreen7()">${w}</div>`).join('')}
      </div>
    </div>
    <div class="card">
      <div class="card-title">Temperature readings (manual entry)</div>
      <div class="grid-2" style="margin-bottom:6px">
        <div><label>Avg ambient (°C)</label>
          <input type="number" inputmode="decimal" value="${formData.weather_avg_ambient_c||''}" placeholder="0"
            onchange="formData.weather_avg_ambient_c=parseFloat(this.value)||null">
        </div>
        <div><label>Max ambient (°C)</label>
          <input type="number" inputmode="decimal" value="${formData.weather_max_ambient_c||''}" placeholder="0"
            onchange="formData.weather_max_ambient_c=parseFloat(this.value)||null">
        </div>
      </div>
      <div class="grid-2">
        <div><label>Avg module temp (°C)</label>
          <input type="number" inputmode="decimal" value="${formData.weather_avg_module_c||''}" placeholder="0"
            onchange="formData.weather_avg_module_c=parseFloat(this.value)||null">
        </div>
        <div><label>Max module temp (°C)</label>
          <input type="number" inputmode="decimal" value="${formData.weather_max_module_c||''}" placeholder="0"
            onchange="formData.weather_max_module_c=parseFloat(this.value)||null">
        </div>
      </div>
    </div>
    <div class="card">
      <div class="flex-between" style="margin-bottom:${formData.rain?'8px':'0'}">
        <div><div style="font-size:12px;font-weight:600">Rain today</div><div class="text-hint">Any precipitation?</div></div>
        <div class="toggle${formData.rain?' on':''}" onclick="formData.rain=!formData.rain;buildScreen7()"></div>
      </div>
      ${formData.rain?`
        <div>
          <label>Intensity</label>
          <div style="display:flex;gap:8px;margin-bottom:8px">
            ${['Light','Moderate','Heavy'].map(r=>`<div class="opt-pill${formData.rain_intensity===r?' selected':''}" onclick="formData.rain_intensity='${r}';buildScreen7()">${r}</div>`).join('')}
          </div>
          <label>Modules cleaned after rain</label>
          <div style="display:flex;gap:8px">
            <div class="opt-pill${formData.rain_modules_cleaned===true?' selected':''}" onclick="formData.rain_modules_cleaned=true;buildScreen7()">Yes</div>
            <div class="opt-pill${formData.rain_modules_cleaned===false&&formData.rain?' selected':''}" onclick="formData.rain_modules_cleaned=false;buildScreen7()">No</div>
          </div>
        </div>`:'' }
    </div>
    <div class="card">
      <div class="card-title">Today's activity</div>
      <textarea rows="3" placeholder="Describe today's maintenance / activity performed..."
        onchange="formData.daily_activity=this.value">${formData.daily_activity||''}</textarea>
    </div>
    <div class="card">
      <div class="card-title">Remarks / observations</div>
      <textarea rows="3" placeholder="Any site observations..."
        onchange="formData.remarks=this.value">${formData.remarks||''}</textarea>
    </div>
  `;
}

// SCREEN 8: PHOTOS
const PHOTO_SLOTS=[
  {key:'wti',label:'WTI gauge'},
  {key:'oti',label:'OTI gauge'},
  {key:'mog',label:'MOG level'},
  {key:'silica',label:'Silica gel'},
  {key:'gen1',label:'General 1'},
  {key:'gen2',label:'General 2'},
  {key:'gen3',label:'General 3'},
];
function buildScreen8(){
  const el=document.getElementById('screen8');
  let slotsHtml='';
  PHOTO_SLOTS.forEach(slot=>{
    const f=photoFiles[slot.key];
    if(f){
      slotsHtml+=`<div class="photo-slot filled" onclick="removePhoto('${slot.key}')">
        <span style="font-size:14px">📷</span>
        <span style="font-size:9px;text-align:center">${slot.label}</span>
        <span style="font-size:8px;color:var(--green-dark)">✓ Added</span>
      </div>`;
    } else {
      slotsHtml+=`<div class="photo-slot empty" onclick="triggerPhoto('${slot.key}')">
        <span style="font-size:18px">+</span>
        <span style="font-size:9px;text-align:center">${slot.label}</span>
      </div>`;
    }
  });
  const count=Object.values(photoFiles).filter(Boolean).length;
  el.innerHTML=`
    <div class="card">
      <div class="flex-between" style="margin-bottom:6px">
        <div class="card-title" style="margin-bottom:0">Site photos</div>
        <span class="badge badge-${count>0?'green':'gray'}">${count} / ${PHOTO_SLOTS.length}</span>
      </div>
      <div class="text-hint" style="margin-bottom:8px">Tap slot to capture or upload · max 5MB each</div>
      <div class="photo-grid">${slotsHtml}</div>
    </div>
  `;
}
let photoSlotTarget='';
function triggerPhoto(key){photoSlotTarget=key;document.getElementById('photoInput').click();}
function handlePhoto(e){
  const file=e.target.files[0];
  if(!file)return;
  if(file.size>5*1024*1024){alert('Photo must be under 5MB');return;}
  photoFiles[photoSlotTarget]=file;
  e.target.value='';
  buildScreen8();
}
function removePhoto(key){delete photoFiles[key];buildScreen8();}
// SCREEN 9: REVIEW & SUBMIT
function buildScreen9(){
  const el=document.getElementById('screen9');
  const zeroInvs=formData.inv_gen.filter(v=>v===0).length;
  const prLow=formData.pr_pct>0&&formData.pr_pct<70;
  const tempHigh=(formData.wti_c||0)>85||(formData.oti_c||0)>85;
  let valRows='';
  valRows+=`<div class="val-row"><div class="v-icon v-icon-ok">✓</div><div class="val-text">Site & date confirmed</div></div>`;
  if(zeroInvs>0){
    valRows+=`<div class="val-row">
      <div class="v-icon v-icon-warn">!</div>
      <div class="val-text">${zeroInvs} inverter(s) with zero kWh</div>
      <div class="ack-badge ${acknowledgements.inv_zero?'done':'pending'}" onclick="acknowledgements.inv_zero=true;buildScreen9()">
        ${acknowledgements.inv_zero?'Acknowledged':'Acknowledge'}</div>
    </div>`;
  }
  if(prLow){
    valRows+=`<div class="val-row">
      <div class="v-icon v-icon-warn">!</div>
      <div class="val-text">PR ${formData.pr_pct}% is below 70%</div>
      <div class="ack-badge ${acknowledgements.pr_low?'done':'pending'}" onclick="acknowledgements.pr_low=true;buildScreen9()">
        ${acknowledgements.pr_low?'Acknowledged':'Acknowledge'}</div>
    </div>`;
  }
  if(tempHigh){
    valRows+=`<div class="val-row">
      <div class="v-icon v-icon-err">!</div>
      <div class="val-text">Transformer temp exceeds 85°C</div>
      <div class="ack-badge ${acknowledgements.temp_high?'done':'pending'}" onclick="acknowledgements.temp_high=true;buildScreen9()">
        ${acknowledgements.temp_high?'Flagged':'Flag'}</div>
    </div>`;
  }
  // Entry validation: impossible values block, doubtful ones need a tick
  const{errors:valErrors,warnings:valWarnings}=validateReport();
  valErrors.forEach(e=>{
    valRows+=`<div class="val-row">
      <div class="v-icon v-icon-err">✕</div>
      <div class="val-text">${escHtml(e.msg)}</div>
      <div class="ack-badge pending" onclick="goToScreen(${e.screen})">Fix →</div>
    </div>`;
  });
  valWarnings.forEach(w=>{
    valRows+=`<div class="val-row">
      <div class="v-icon v-icon-warn">!</div>
      <div class="val-text">${escHtml(w.msg)}</div>
      <div class="ack-badge ${acknowledgements[w.key]?'done':'pending'}" onclick="acknowledgements['${w.key}']=true;buildScreen9()">
        ${acknowledgements[w.key]?'Confirmed':'Confirm'}</div>
    </div>`;
  });
  if(!zeroInvs&&!prLow&&!tempHigh&&!valErrors.length&&!valWarnings.length){
    valRows+=`<div class="val-row"><div class="v-icon v-icon-ok">✓</div><div class="val-text">All checks passed</div></div>`;
  }
  let canSubmit=true;
  if(zeroInvs>0&&!acknowledgements.inv_zero)canSubmit=false;
  if(prLow&&!acknowledgements.pr_low)canSubmit=false;
  if(tempHigh&&!acknowledgements.temp_high)canSubmit=false;
  if(valErrors.length)canSubmit=false;
  if(valWarnings.some(w=>!acknowledgements[w.key]))canSubmit=false;
  const photoCount=Object.values(photoFiles).filter(Boolean).length;
  const dateStr=formData.report_date?new Date(formData.report_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
  const gridMins=(formData.grid_outage_details||[]).reduce((a,o)=>a+calcMins(o.from,o.to),0);
  const plantMins=(formData.plant_outage_details||[]).reduce((a,o)=>a+calcMins(o.from,o.to),0);
  el.innerHTML=`
    <div class="card"><div class="card-title">Validation checks</div>${valRows}</div>
    <div class="card">
      <div class="card-title">Summary</div>
      <div class="summary-row"><span class="summary-label">Site</span><span class="summary-value text-blue">${formData.site_name}</span></div>
      <div class="summary-row"><span class="summary-label">Date</span><span class="summary-value">${dateStr}</span></div>
      <div class="summary-row"><span class="summary-label">Total generation</span><span class="summary-value text-green">${formData.total_gen_kwh.toFixed(1)} kWh</span></div>
      <div class="summary-row"><span class="summary-label">DC CUF / AC CUF</span><span class="summary-value">${formData.dc_cuf_pct}% / ${formData.ac_cuf_pct}%</span></div>
      <div class="summary-row"><span class="summary-label">PR</span><span class="summary-value">${formData.pr_pct}%</span></div>
      <div class="summary-row"><span class="summary-label">Grid outage</span><span class="summary-value">${formData.grid_outage?`<span class="badge badge-yellow">${gridMins} min</span>`:'<span class="badge badge-green">No</span>'}</span></div>
      <div class="summary-row"><span class="summary-label">Plant outage</span><span class="summary-value">${formData.plant_outage?`<span class="badge badge-red">${plantMins} min</span>`:'<span class="badge badge-green">No</span>'}</span></div>
      <div class="summary-row"><span class="summary-label">WTI / OTI</span><span class="summary-value">${formData.wti_c||0}°C / ${formData.oti_c||0}°C</span></div>
      <div class="summary-row"><span class="summary-label">MOG level</span><span class="summary-value">${formData.mog_level||'—'}</span></div>
      <div class="summary-row"><span class="summary-label">Rain</span><span class="summary-value">${formData.rain?(formData.rain_intensity||'Yes'):'No'}</span></div>
      <div class="summary-row"><span class="summary-label">Photos</span><span class="summary-value">${photoCount}</span></div>
    </div>
  `;
  document.getElementById('btnNext').disabled=!canSubmit;
}

// SUBMIT
async function submitReport(){
  // Last gate: screen 9 disables the button, but a stale screen or a direct
  // call must not get past impossible values either.
  const{errors:valErrors}=validateReport();
  if(valErrors.length){
    showToast(valErrors[0].msg,'error');
    goToScreen(valErrors[0].screen);
    showScreenErrors(valErrors[0].screen);
    return;
  }
  const btn=document.getElementById('btnNext');
  btn.disabled=true;btn.textContent='Submitting...';
  try{
    const uploadedUrls={};
    for(const [key,file] of Object.entries(photoFiles)){
      if(!file)continue;
      const path=`${formData.site_name}/${formData.report_date}/${key}_${Date.now()}.jpg`;
      try{
        const{data:upData,error:upErr}=await sb.storage.from('dgr-photos').upload(path,file);
        if(!upErr){
          const{data:urlData}=sb.storage.from('dgr-photos').getPublicUrl(path);
          if(urlData)uploadedUrls[key]=urlData.publicUrl;
        }
      }catch(e){}
    }
    const payload={
      site_name:formData.site_name,
      report_date:formData.report_date,
      submitted_by_phone:formData.submitted_by_phone,
      submitted_by_name:formData.submitted_by_name,
      dc_capacity_kw:formData.dc_capacity_kw,
      ac_capacity_kw:formData.ac_capacity_kw,
      inv_gen:formData.inv_gen||[],
      inv_strings:formData.strings_per_inv||[],
      inv_strings_count:formData.inv_strings_count||[],
      inv_module_wp:formData.inv_module_wp||[],
      inv_modules_cleaned:formData.inv_modules_cleaned,
      total_gen_kwh:formData.total_gen_kwh,
      peak_radiation_wm2:formData.peak_radiation_wm2,
      poa_kwh_m2:formData.poa_kwh_m2,
      poa_missing_reason:formData.poa_missing_reason||null,
      late_reason:formData.late_reason||null,
      peak_power_kwh:formData.peak_power_kwh,
      ac_cuf_pct:formData.ac_cuf_pct,
      dc_cuf_pct:formData.dc_cuf_pct,
      pr_pct:formData.pr_pct,
      grid_outage:formData.grid_outage,
      grid_outage_details:formData.grid_outage_details.length>0?formData.grid_outage_details:null,
      plant_outage:formData.plant_outage,
      plant_outage_details:formData.plant_outage_details.length>0?formData.plant_outage_details:null,
      wti_c:formData.wti_c, wti_peak_time:formData.wti_peak_time||null,
      oti_c:formData.oti_c, oti_peak_time:formData.oti_peak_time||null,
      mog_level:formData.mog_level||null,
      silica_gel:formData.silica_gel||null,
      cleaning_c1_status:formData.cleaning_c1_status,cleaning_c1_tds:formData.cleaning_c1_tds,
      cleaning_c2_status:formData.cleaning_c2_status,cleaning_c2_tds:formData.cleaning_c2_tds,
      cleaning_c3_status:formData.cleaning_c3_status,cleaning_c3_tds:formData.cleaning_c3_tds,
      modules_cleaned_today:formData.modules_cleaned_today,
      modules_total:formData.modules_total,
      grass_rows_cleaned:formData.grass_rows_cleaned,
      grass_rows_uncleaned:formData.grass_rows_uncleaned,
      grass_rows_total:formData.grass_rows_total,
      cameras_total:formData.cameras_total,
      cameras_working:formData.cameras_working,
      cameras_not_working:formData.cameras_not_working,
      weather:formData.weather,
      rain:formData.rain, rain_intensity:formData.rain_intensity||null,
      rain_modules_cleaned:formData.rain_modules_cleaned,
      weather_avg_ambient_c:formData.weather_avg_ambient_c,
      weather_max_ambient_c:formData.weather_max_ambient_c,
      weather_avg_module_c:formData.weather_avg_module_c,
      weather_max_module_c:formData.weather_max_module_c,
      daily_activity:formData.daily_activity||null,
      remarks:formData.remarks,
      image_urls:Object.keys(uploadedUrls).length>0?uploadedUrls:null,
      weather_auto:formData.weather_auto||null,
      status:'pending',
      reviewed_by:null,
      reviewed_at:null,
      review_note:null
    };
    // Stamp the engineer's portal check-in for this site/date (attendance.js).
    // Times out in 4s and never throws, so a slow portal cannot block a submission.
    Object.assign(payload,await stampCheckin(payload.site_name,payload.report_date));
    // Remove undefined values
    Object.keys(payload).forEach(k=>{if(payload[k]===undefined)payload[k]=null;});
    // Save draft to localStorage before network call — protects against connection drops
    try{localStorage.setItem('dgr_draft',JSON.stringify({payload,savedAt:new Date().toISOString()}));}catch(e){}
    if(navigator.onLine){
      const{error}=await sb.from('dgr_submissions').upsert(payload,{onConflict:'site_name,report_date'});
      if(error){
        btn.disabled=false;btn.textContent='Submit Report';
        const detail=[error.message,error.details,error.hint].filter(Boolean).join(' | ');
        alert('Submit failed: '+detail+'\n\nContact admin if issue persists.');
        return;
      }
    } else await saveOffline(payload);
    // Clear draft on successful submit
    try{localStorage.removeItem('dgr_draft');}catch(e){}
    goToScreen(10);
  }catch(e){
    btn.disabled=false;btn.textContent='Submit Report';
    const isNetworkErr=e.message&&(e.message.includes('fetch')||e.message.includes('network')||e.message.includes('NetworkError'));
    if(isNetworkErr){
      alert('Network error — check your signal and tap Submit again.\n\nYour data is saved and ready to retry.');
    } else {
      alert('Submit failed: '+e.message+'\n\nContact admin if issue persists.');
    }
  }
}

// SCREEN 10: SUBMITTED
function buildScreen10(){
  const el=document.getElementById('screen10');
  setTimeout(loadSubmitAlerts,600);   // the database trigger has run by the time the upsert returned
  const dateStr=formData.report_date?new Date(formData.report_date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'';
  const waMsg=buildWhatsAppMsg();
  el.innerHTML=`
    <div style="text-align:center;padding:20px 0">
      <div class="success-icon">✓</div>
      <div style="font-size:16px;font-weight:700;color:var(--green);margin-bottom:4px">Report submitted!</div>
      <div style="font-size:11px;color:var(--gray)">${formData.site_name} · ${dateStr} · Awaiting approval</div>
    </div>
    <div class="card" style="background:var(--green-light);border-color:var(--green-border)">
      <div style="font-size:11px;display:flex;flex-direction:column;gap:6px">
        <div class="flex-between"><span>Saved to database</span><span style="color:var(--green-dark);font-weight:600">✓ Done</span></div>
        <div class="flex-between"><span>Manager approval</span><span style="color:var(--amber);font-weight:600">⏳ Pending</span></div>
      </div>
    </div>
    <div id="submitAlerts"></div>
    <div style="display:none">
    </div>
    <div class="card">
      <div class="card-title">WhatsApp summary</div>
      <div class="wa-preview">${escHtml(waMsg)}</div>
      <button class="btn-whatsapp" onclick="shareWhatsApp()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.625.846 5.059 2.284 7.034L.789 23.492l4.625-1.476A11.929 11.929 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818c-2.168 0-4.19-.578-5.938-1.586l-.425-.253-2.744.877.875-2.685-.278-.44A9.777 9.777 0 012.182 12c0-5.422 4.396-9.818 9.818-9.818 5.422 0 9.818 4.396 9.818 9.818 0 5.422-4.396 9.818-9.818 9.818z"/></svg>
        Share on WhatsApp
      </button>
    </div>
    <button class="btn btn-secondary btn-block" onclick="switchTab('dgr')" style="margin-top:8px">← Back to home</button>
  `;
}

function buildWhatsAppMsg(){
  const dc_mw=formData.dc_capacity_kw?(formData.dc_capacity_kw/1000).toFixed(2):'—';
  const ac_mw=formData.ac_capacity_kw?(formData.ac_capacity_kw/1000).toFixed(2):'—';
  const d=formData.report_date?formData.report_date.split('-').reverse().join('-'):'';

  // Inverter lines with DC performance fields + loss warning emoji
  const inv=formData.inv_gen||[];
  const n=inv.length;
  const dcPerf=calcDCPerf(n);
  let invLines='';
  const highLossInvs=[];
  for(let i=0;i<n;i++){
    const p=dcPerf[i];
    const kwh=inv[i]||0;
    const emoji=kwh===0?'🔴':p.sc>0?getLossEmoji(p.loss):'';
    let line=`${emoji?emoji+' ':''}Inv ${i+1}: ${kwh} kWh`;
    if(p.sc>0){
      line+=` | Str: ${p.sc} | DC: ${p.dc} kW | CUF: ${p.dcCuf}%`;
      const lossVal=(p.loss!==null&&isFinite(p.loss)&&p.loss>=0)?p.loss:null;
      line+=` | Loss: ${lossVal!==null?lossVal+'%':'—'}`;
      if(lossVal!==null&&lossVal>4){
        highLossInvs.push({idx:i+1,loss:lossVal,label:getLossLabel(lossVal),emoji:getLossEmoji(lossVal)});
      }
    }
    invLines+=(i>0?'\n':'')+line;
  }
  // Loss summary section (sorted highest loss first)
  let lossSummary='';
  if(highLossInvs.length>0){
    highLossInvs.sort((a,b)=>b.loss-a.loss);
    lossSummary=`\n\n⚠️ Loss Alert (${highLossInvs.length} inverter${highLossInvs.length>1?'s':''} need attention):\n`;
    lossSummary+=highLossInvs.map(x=>`${x.emoji} Inv ${x.idx}: Loss ${x.loss} — ${x.label}`).join('\n');
  }
  const bestInv=dcPerf.find(p=>p.isBest);
  const bestLine=bestInv?`\n✅ Best Performance: Inv ${dcPerf.indexOf(bestInv)+1} (CUF: ${bestInv.dcCuf}%)`:'';


  // Grid outage details
  const gridMins=(formData.grid_outage_details||[]).reduce((a,o)=>a+calcMins(o.from,o.to),0);
  let gridDetails='';
  if(formData.grid_outage&&formData.grid_outage_details){
    formData.grid_outage_details.forEach(o=>{
      gridDetails+=`\n  ${to12h(o.from)||'?'} – ${to12h(o.to)||'?'} · ${o.reason||''}${o.reason==='Others'?' '+( o.reason_other||''):''}`;
    });
  }

  // Plant outage details
  const plantMins=(formData.plant_outage_details||[]).reduce((a,o)=>a+calcMins(o.from,o.to),0);
  let plantDetails='';
  if(formData.plant_outage&&formData.plant_outage_details){
    formData.plant_outage_details.forEach(o=>{
      plantDetails+=`\n  ${to12h(o.from)||'?'} – ${to12h(o.to)||'?'} · ${o.fault_code||''}${o.sub_fault?' ('+o.sub_fault+')':''}`;
    });
  }

  return `TODAY DGR 🌞
Site :- ${formData.site_name}
DC :- ${dc_mw} MW | AC :- ${ac_mw} MW
Date :- ${d}

${invLines}
Total :- ${formData.total_gen_kwh} kWh

Peak radiation :- ${formData.peak_radiation_wm2||0} W/m²
POA :- ${formData.poa_kwh_m2>0?formData.poa_kwh_m2+' kWh/m²':'not recorded ('+(formData.poa_missing_reason||'no reason')+')'}
Peak Power :- ${formData.peak_power_kwh||0} kWh
DC CUF :- ${formData.dc_cuf_pct}% | AC CUF :- ${formData.ac_cuf_pct}%
PR :- ${formData.pr_pct}%

Grid outage :- ${formData.grid_outage?`Yes (${gridMins} min)${gridDetails}`:'No'}
Plant outage :- ${formData.plant_outage?`Yes (${plantMins} min)${plantDetails}`:'No'}

WTI :- ${formData.wti_c||0}°C (${formData.wti_peak_time||'—'})
OTI :- ${formData.oti_c||0}°C (${formData.oti_peak_time||'—'})
MOG :- ${formData.mog_level||'—'} | Silica gel :- ${formData.silica_gel||'—'}

Ambient temp :- Avg ${formData.weather_avg_ambient_c||'—'}°C / Max ${formData.weather_max_ambient_c||'—'}°C
Module temp :- Avg ${formData.weather_avg_module_c||'—'}°C / Max ${formData.weather_max_module_c||'—'}°C
Weather :- ${formData.weather||'—'} | Rain :- ${formData.rain?(formData.rain_intensity||'Yes'):'No'}

Module cleaning :- C1: ${formData.cleaning_c1_status} | C2: ${formData.cleaning_c2_status} | C3: ${formData.cleaning_c3_status}
Modules cleaned :- ${formData.modules_cleaned_today||0} / ${formData.modules_total||'—'}
Grass cutting :- ${(()=>{const c=parseInt(formData.grass_rows_cleaned,10)||0,u=parseInt(formData.grass_rows_uncleaned,10)||0,tt=parseInt(formData.grass_rows_total,10)||0,t=tt>0?tt:c+u;return t>0?`${c} of ${t} rows (${Math.round(c/t*100)}%)`:'not recorded';})()}
Cameras :- ${(()=>{const t=parseInt(formData.cameras_total,10)||0,w=parseInt(formData.cameras_working,10)||0;return t>0?`${w} of ${t} working${t-w>0?` (${t-w} down)`:''}`:'not recorded';})()}

Activity :- ${formData.daily_activity||'—'}
Remarks :- ${formData.remarks||'—'}

Submitted by :- ${formData.submitted_by_name}${lossSummary}${bestLine}

✅ Normal  ⚠️ High Loss  🔴 Critical / Zero`;
}
function shareWhatsApp(){
  const encoded=encodeURIComponent(buildWhatsAppMsg());
  if(/Android|iPhone|iPad/i.test(navigator.userAgent)){
    // Open WhatsApp app directly — no Chrome middleman
    window.location.href='whatsapp://send?text='+encoded;
  } else {
    window.open('https://wa.me/?text='+encoded,'_blank');
  }
}
function escHtml(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
// Parse review_note: if JSON → return object; if plain string → {general: string}
function getFieldNotes(raw){
  if(!raw)return{};
  try{const p=JSON.parse(raw);if(typeof p==='object'&&p!==null)return p;}catch(e){}
  return{general:raw};
}


// Alerts the database raised for the report just filed (trigger on dgr_submissions)
async function loadSubmitAlerts(){
  const host=document.getElementById('submitAlerts');
  if(!host||!formData.site_name)return;
  try{
    const{data}=await sb.from('dgr_tickets').select('id,title,priority,rule_key')
      .eq('source','auto').eq('site_name',formData.site_name).eq('alert_date',formData.report_date)
      .in('status',['open','l1_approved']);
    if(!data||!data.length)return;
    host.innerHTML=`<div class="card" style="background:var(--red-light);border-color:var(--red-border)">
      <div class="card-title" style="color:var(--red)">${data.length} alert${data.length===1?'':'s'} raised from this report</div>
      ${data.map(t=>`<div style="font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--red-border)">
          <span class="badge ${t.priority==='critical'?'badge-red':'badge-yellow'}">${t.priority}</span> ${escHtml(t.title)}</div>`).join('')}
      <button class="btn btn-secondary" style="margin-top:8px;padding:7px;font-size:11px" onclick="switchTab('tickets')">Open tickets</button>
    </div>`;
  }catch(e){}
}
