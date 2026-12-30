/* 1. CONFIGURATION */
const CONFIG={storageKey:"mednexus_ai_v1",defaultRounds:30};
const ICONS={
grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
hospital:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M5 21V5l7-3 7 3v16M9 9h2V7h2v2h2v2h-2v2h-2v-2H9z"/></svg>',
train:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 5-7 8-7s7 2 8 7"/></svg>',
database:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 2 4 3 8 3s8-1 8-3V5M4 12v7c0 2 4 3 8 3s8-1 8-3v-7"/></svg>',
chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18M7 16l4-5 3 3 5-7"/></svg>',
report:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6v20h12V6z"/><path d="M14 2v4h4M8 12h8M8 16h8M8 8h2"/></svg>',
groups:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="3"/><circle cx="17" cy="7" r="2"/><circle cx="18" cy="17" r="3"/><path d="M2 21c1-5 4-7 7-7 2 0 4 1 5 3M15 13c3-1 6 1 7 4"/></svg>',
bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>'
};

/* 2. DEMO DATA */
const HOSPITAL_NAMES=["Apollo City Medical Centre","Sunrise Multispeciality Hospital","Greenfield Healthcare","Metro Diabetes Institute","Harmony Medical Centre","Lifeline General Hospital","Silver Oak Hospital","Nova Healthcare Institute","CarePoint Medical Centre","Zenith Hospital","BlueCross Medical Centre","Unity Healthcare","Prime Diabetes Centre","Medisphere Hospital","Hopewell Medical Institute"];
const LOCATIONS=["Mumbai","Bengaluru","Pune","Delhi","Chennai","Hyderabad","Kolkata","Ahmedabad","Jaipur","Lucknow","Chandigarh","Indore","Surat","Nagpur","Coimbatore"];
function seeded(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function makeHospitals(){const r=seeded(1701);return HOSPITAL_NAMES.map((name,i)=>({id:`H-${String(i+1).padStart(3,"0")}`,name,location:LOCATIONS[i],email:`it${i+1}@${name.toLowerCase().replace(/[^a-z]/g,"")}.demo`,status:i===9||i===13?"offline":"online",certificate:"Verified",records:3200+Math.floor(r()*2800),trust:92-Math.floor(r()*22),group:Math.floor(i/3),malicious:false,dropped:false,lastActive:new Date(Date.now()-r()*86400000).toISOString(),history:[{round:1,status:"Participated"},{round:2,status:"Participated"}]}))}
const USERS=[
{email:"admin@mednexus.ai",password:"Admin@123",role:"admin",name:"Aarav Mehta",hospital:null},
{email:"hospital@mednexus.ai",password:"Hospital@123",role:"hospital",name:"Priya Nair",hospital:"H-001"},
{email:"doctor@mednexus.ai",password:"Doctor@123",role:"doctor",name:"Dr. Rohan Shah",hospital:"H-001"},
{email:"privacy@mednexus.ai",password:"Privacy@123",role:"privacy",name:"Leena Kapoor",hospital:null}
];

/* 3. STATE MANAGEMENT */
function initialState(){
 const hs=makeHospitals();
 return {currentUser:null,currentPage:"overview",hospitalFilter:"",training:{running:false,paused:false,currentRound:0,totalRounds:CONFIG.defaultRounds,progress:0,speed:1000,version:"v1.0.0",loss:0.438,auroc:.742,history:[],speedMs:1000},privacy:{epsilon:3,delta:0.00001,budgetUsed:2.4},hospitals:hs,groups:[0,1,2,3,4].map(g=>({id:g+1,hospitals:hs.slice(g*3,g*3+3).map(h=>h.id),status:"Ready",completed:false,aggregates:[5,8,4]})),securityEvents:[],notifications:[{id:1,text:"Hospital dropout detected in H-010",time:"12 min ago",read:false,type:"warning"},{id:2,text:"Privacy budget warning at 82%",time:"1 hr ago",read:true,type:"privacy"},{id:3,text:"Round 8 aggregation completed",time:"3 hr ago",read:true,type:"training"}],auditLogs:[{time:new Date().toISOString(),action:"System initialized",actor:"System",type:"system"}],predictions:[],attacks:[],dataset:{partition:"H-001",records:4286,missing:2.1,duplicates:18,preprocessed:false},modelMetrics:{auroc:.742,auprc:.681,recall:.746,precision:.714,f1:.729,loss:.438,tn:1701,fp:299,fn:254,tp:746},sidebarCollapsed:false};
}
let appState=loadState();
function loadState(){try{let s=JSON.parse(localStorage.getItem(CONFIG.storageKey));if(s&&s.hospitals&&s.groups)return s}catch(e){}return initialState()}
function saveState(){localStorage.setItem(CONFIG.storageKey,JSON.stringify(appState))}
function addAudit(action,type="action",actor){appState.auditLogs.unshift({time:new Date().toISOString(),action,actor:actor||(appState.currentUser?.name||"System"),type});saveState()}
function notify(text,type="info"){appState.notifications.unshift({id:Date.now(),text,time:"Just now",read:false,type});saveState();let count=document.querySelector("#notifications .badge-count");if(count)count.textContent=appState.notifications.filter(n=>!n.read).length;toast(text)}

/* 4. RBAC */
const PAGES={
admin:[["overview","Network Overview",ICONS.grid],["hospitals","Hospital Management",ICONS.hospital],["training","Federated Training",ICONS.train],["groups","Groups & Trust",ICONS.groups],["attacks","Adversarial Lab",ICONS.shield],["security","Security Centre",ICONS.shield],["datasets","Dataset Management",ICONS.database],["analytics","Model Analytics",ICONS.chart],["reports","Reports",ICONS.report],["audit","Audit Logs",ICONS.report]],
hospital:[["overview","My Hospital",ICONS.grid],["hospitals","Hospital Profile",ICONS.hospital],["training","Local Training",ICONS.train],["groups","My Group",ICONS.groups],["datasets","Local Dataset",ICONS.database],["predictions","Prediction History",ICONS.user],["reports","Reports",ICONS.report]],
doctor:[["overview","Clinical Overview",ICONS.grid],["predictions","Readmission Risk",ICONS.user],["analytics","Model Context",ICONS.chart],["reports","Prediction Reports",ICONS.report]],
privacy:[["overview","Security Overview",ICONS.shield],["security","Privacy & Security",ICONS.shield],["groups","Trust Scores",ICONS.groups],["attacks","Adversarial Lab",ICONS.shield],["audit","Audit Logs",ICONS.report],["reports","Compliance Reports",ICONS.report]]
};
function can(page){return PAGES[appState.currentUser.role].some(p=>p[0]===page)}
function requireRole(...roles){return roles.includes(appState.currentUser?.role)}

/* 5. COMPONENTS */
function logoMark(){return `<svg class="logo-mark" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="#38BDF8"/><path d="M17 7h6v10h10v6H23v10h-6V23H7v-6h10z" fill="#10233F"/><circle cx="10" cy="10" r="3" fill="#fff"/><circle cx="30" cy="10" r="3" fill="#fff"/><circle cx="30" cy="30" r="3" fill="#fff"/><circle cx="10" cy="30" r="3" fill="#fff"/><path d="M12 12l16 16M28 12L12 28" stroke="#0D9488" stroke-width="1.5"/></svg>`}
function logo(){return `<div class="logo">${logoMark()}<div><div class="brand-name">MEDNEXUS AI</div><small style="color:#718096">Federated Healthcare</small></div></div>`}
function kpi(label,value,sub=""){return `<div class="kpi"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div><div class="kpi-sub">${sub}</div></div>`}
function status(type,text){return `<span class="status ${type}">${text}</span>`}
function card(title,body,headRight=""){return `<section class="card"><div class="card-head"><div class="card-title">${title}</div>${headRight}</div><div class="card-body">${body}</div></section>`}
function lineChart(values,width=600,height=220,color="#0d9488",label=""){let max=Math.max(...values)*1.08,min=Math.min(...values)*.92;let pts=values.map((v,i)=>`${i*(width/(values.length-1||1))},${height-(v-min)/(max-min||1)*(height-30)-10}`).join(" ");let area=`${pts} ${width},${height} 0,${height}`;return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".18"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><polygon points="${area}" fill="url(#fade)"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3"/>${values.map((v,i)=>`<circle cx="${i*(width/(values.length-1||1))}" cy="${height-(v-min)/(max-min||1)*(height-30)-10}" r="3" fill="#fff" stroke="${color}" stroke-width="2"/>`).join("")}</svg>`}
function barChart(vals,labels){let max=Math.max(...vals)||1;return `<div style="display:flex;align-items:flex-end;height:180px;gap:12px;border-bottom:1px solid var(--border);padding:10px 10px 0">${vals.map((v,i)=>`<div style="flex:1;text-align:center"><div style="height:${v/max*150}px;background:#0d9488;border-radius:4px 4px 0 0"></div><small style="color:#718096">${labels[i]}</small></div>`).join("")}</div>`}
function toast(text){let stack=document.querySelector(".toast-stack");if(!stack)return;let el=document.createElement("div");el.className="toast";el.textContent=text;stack.appendChild(el);setTimeout(()=>el.remove(),3500)}
function openModal(title,body,footer=""){let m=document.getElementById("modal");m.querySelector(".modal-head strong").textContent=title;m.querySelector(".modal-body").innerHTML=body;m.querySelector(".modal-foot").innerHTML=footer||`<button class="btn" data-modal-close>Close</button>`;m.classList.add("open")}
function closeModal(){document.getElementById("modal").classList.remove("open")}

/* 6. NAVIGATION */
function getPageTitle(){let p=PAGES[appState.currentUser.role].find(x=>x[0]===appState.currentPage);return p?p[1]:"Overview"}
function render(){
 if(!appState.currentUser){renderLogin();return}
 const role=appState.currentUser.role;
 document.getElementById("app").innerHTML=`<div class="app ${appState.sidebarCollapsed?"collapsed":""}"><aside class="sidebar ${appState.mobileSidebar?"mobile-open":""}"><div class="side-head">${logo()}<button class="icon-btn small" id="collapse" title="Collapse sidebar">‹</button></div><nav class="side-nav">${PAGES[role].map(p=>`<button class="nav-item ${appState.currentPage===p[0]?"active":""}" data-page="${p[0]}">${p[2]}<span>${p[1]}</span></button>`).join("")}${role==="admin"?'<button class="nav-item" id="resetApp"><span>Reset demo</span></button>':""}</nav></aside><main class="main"><header class="topbar"><button class="icon-btn" id="mobileMenu">☰</button><div style="margin-left:14px"><strong>${getPageTitle()}</strong></div><div class="search"><input id="globalSearch" placeholder="Search network, hospital or report"></div><div class="topbar-actions"><button class="icon-btn" id="trainingStatus" title="Training status">${appState.training.running?"▶":"■"}${appState.training.running?'<span class="badge-count">Live</span>':''}</button><button class="icon-btn" id="notifications" title="Notifications">${ICONS.bell}<span class="badge-count">${appState.notifications.filter(n=>!n.read).length}</span></button><div class="profile"><div class="avatar">${appState.currentUser.name.split(" ").map(x=>x[0]).join("").slice(0,2)}</div><div><strong>${appState.currentUser.name}</strong><div class="role-badge">${role==="admin"?"Network Coordinator":role==="hospital"?"Hospital Admin":role==="doctor"?"Clinical User":"Privacy Officer"}</div></div></div><button class="btn small" id="logout">Logout</button></div></header><div class="content" id="content"></div></main></div><div class="modal-backdrop" id="modal"><div class="modal"><div class="modal-head"><strong></strong><button class="icon-btn" data-modal-close>×</button></div><div class="modal-body"></div><div class="modal-foot"></div></div></div><div class="toast-stack"></div>`;
 if(!can(appState.currentPage))appState.currentPage="overview";
 renderPage();
 bindShell();
}
function renderLogin(){
 document.getElementById("app").innerHTML=`<div class="login-page"><section class="login-brand"><div class="logo">${logoMark()}<div><strong>MEDNEXUS AI</strong><div style="font-size:12px;color:#b9c8dc">Privacy-Preserving Federated Healthcare Intelligence Network</div></div></div><div><h2 style="font-size:38px;line-height:1.15;margin-bottom:16px">Collaborative Intelligence.<br>Confidential Healthcare.</h2><p class="tagline">A zero-trust federated learning network demonstration.</p></div><small>Demonstration environment • No real patient data • Backend security required for production</small></section><main class="login-main"><div class="login-card"><h1>Sign in to MEDNEXUS AI</h1><p style="color:#718096;margin-bottom:24px">Enter your demo account credentials</p><form id="loginForm"><div class="field"><label>Email address</label><input type="email" name="email" value="admin@mednexus.ai" required></div><div class="field"><label>Password</label><div style="display:flex"><input type="password" name="password" value="Admin@123" required><button type="button" class="btn" id="togglePassword" style="margin-left:6px">Show</button></div></div><label style="display:flex;gap:7px;margin-bottom:16px"><input type="checkbox" name="remember"> Remember me</label><button class="btn primary" style="width:100%">Sign in</button></form><div class="demo-grid">${USERS.map(u=>`<button class="demo-btn" data-demo="${u.role}"><strong>${u.role==="admin"?"Network Coordinator":u.role==="hospital"?"Hospital Admin":u.role==="doctor"?"Doctor":"Privacy Officer"}</strong><br><small>${u.email}</small></button>`).join("")}</div></div></main></div>`;
 bindLogin();
}
function bindLogin(){
 document.querySelectorAll("[data-demo]").forEach(b=>b.onclick=()=>{let u=USERS.find(x=>x.role===b.dataset.demo);document.querySelector("[name=email]").value=u.email;document.querySelector("[name=password]").value=u.password});
 document.getElementById("togglePassword").onclick=e=>{let i=document.querySelector("[name=password]");i.type=i.type==="password"?"text":"password";e.target.textContent=i.type==="password"?"Show":"Hide"};
 document.getElementById("loginForm").onsubmit=e=>{e.preventDefault();let fd=new FormData(e.target);let u=USERS.find(x=>x.email===fd.get("email")&&x.password===fd.get("password"));if(!u){toast("Invalid demo credentials");return}appState.currentUser={...u};appState.currentPage="overview";addAudit("User logged in","login",u.name);saveState();render()};
}
function bindShell(){
 document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{if(!can(b.dataset.page))return toast("Access restricted");appState.currentPage=b.dataset.page;saveState();render()});
 document.getElementById("collapse").onclick=()=>{appState.sidebarCollapsed=!appState.sidebarCollapsed;saveState();render()};
 document.getElementById("mobileMenu").onclick=()=>{appState.mobileSidebar=!appState.mobileSidebar;render()};
 document.getElementById("logout").onclick=()=>{addAudit("User logged out","logout");appState.currentUser=null;saveState();render()};
 document.getElementById("resetApp")?.addEventListener("click",()=>{if(!requireRole("admin"))return toast("Restricted action");openModal("Reset Demonstration","This restores all hospitals, training state, predictions and security events.",`<button class="btn" data-modal-close>Cancel</button><button class="btn danger" id="confirmReset">Reset demo</button>`);document.getElementById("confirmReset").onclick=()=>{clearInterval(trainingTimer);trainingTimer=null;localStorage.removeItem(CONFIG.storageKey);appState=initialState();closeModal();render()};});
 document.getElementById("notifications").onclick=()=>openModal("Notifications",appState.notifications.map(n=>`<div class="alert-item"><div class="alert-dot" style="background:${n.read?"#94a3b8":"#dc2626"}"></div><div style="flex:1"><strong>${n.text}</strong><div style="color:#718096;font-size:12px">${n.time}</div></div><button class="btn small" data-delete-notification="${n.id}" aria-label="Delete notification">Delete</button></div>`).join("")||'<div class="empty">No notifications</div>',`<button class="btn" id="markRead">Mark all read</button><button class="btn" data-modal-close>Close</button>`);
 document.getElementById("trainingStatus").onclick=()=>{if(can("training")){appState.currentPage="training";render()}else toast(appState.training.running?"Federated training is running":"No training job is active")};
 document.getElementById("globalSearch").onkeydown=e=>{if(e.key!=="Enter")return;let q=e.currentTarget.value.trim();if(!q)return;let h=appState.hospitals.find(x=>`${x.id} ${x.name}`.toLowerCase().includes(q.toLowerCase()));if(h&&can("hospitals")){appState.currentPage="hospitals";appState.hospitalSearch=q;render()}else if(can("audit")&&appState.auditLogs.some(x=>x.action.toLowerCase().includes(q.toLowerCase()))){appState.currentPage="audit";render()}else toast("No matching hospital or audit event")};
 document.querySelectorAll("[data-modal-close]").forEach(b=>b.onclick=closeModal);
 setTimeout(()=>document.querySelector("[data-modal-close]")?.addEventListener("click",closeModal),0);
}
function globalClick(e){
 if(e.target.closest("#markRead")){appState.notifications.forEach(n=>n.read=true);saveState();closeModal();render()}
 const remove=e.target.closest("[data-delete-notification]");
 if(remove){appState.notifications=appState.notifications.filter(n=>String(n.id)!==remove.dataset.deleteNotification);saveState();closeModal();render()}
 const exportButton=e.target.closest("[data-prediction-export]");
 if(exportButton){const p=appState.predictions.find(x=>x.hospital===(appState.currentUser.hospital||"H-001"));if(!p)return toast("No prediction available to export");if(exportButton.dataset.predictionExport==="csv")downloadCSV(`Patient,Risk,Category,Model,Timestamp\n${p.patient},${p.risk},${p.category},${p.version},${p.time}`,"prediction");else printReport(`Prediction report — ${p.patient}`);addAudit(`Prediction report exported: ${p.patient}`,"report");}
}
document.addEventListener("click",globalClick);

/* 7. DASHBOARD */
function overviewPage(){
 let r=appState.currentUser.role;
 if(r==="hospital")return hospitalDashboard();
 if(r==="doctor")return doctorDashboard();
 if(r==="privacy")return privacyDashboard();
 let active=appState.hospitals.filter(h=>h.status==="online").length;
 let suspicious=appState.hospitals.filter(h=>h.trust<80).length;
 let convergence=appState.training.history.length?appState.training.history.map(h=>h.loss):[.48,.47,.45,.44,.44,.43];
 return `<div class="page-head"><div><h1>Network Overview</h1><p>Monitor your federated healthcare intelligence network.</p></div><button class="btn primary" data-nav="training">Open training console</button></div><div class="kpi-grid">${kpi("Registered Hospitals",appState.hospitals.length,"Simulated institutions")}${kpi("Active Hospitals",active,`${appState.hospitals.length-active} disconnected`)}${kpi("Training Rounds",`${appState.training.currentRound}/${appState.training.totalRounds}`,"Planned 30–50 rounds")}${kpi("Global AUROC",appState.modelMetrics.auroc.toFixed(3),"Synthetic demonstration")}${kpi("Privacy Level",`ε = ${appState.privacy.epsilon}`,appState.privacy.epsilon<=1?"Strong":"Demonstration setting")}${kpi("Security Alerts",suspicious,"Require review")}</div><div class="grid grid-2"><section>${card("Network Status",`<div class="topology"><div class="node-cloud">${appState.hospitals.map(h=>`<button class="top-node" data-hospital="${h.id}" title="${h.name}">${h.id}<br>${h.status==="online"?"●":"○"}</button>`).join("")}</div><div class="server-node">FEDERATED<br>SERVER</div><div class="node-cloud">${[`${appState.groups.length} Secure<br>Groups`,"Coordinate-wise<br>Median","Global<br>Model"].map(x=>`<div class="top-node">${x}</div>`).join("")}</div></div>`)} </section>${card("Training Progress",`<div style="display:flex;justify-content:space-between;margin-bottom:8px"><span>${appState.training.running?(appState.training.paused?"Paused":"Running"):"Ready"}</span><strong>Round ${appState.training.currentRound}/${appState.training.totalRounds}</strong></div><div class="progress"><i style="width:${appState.training.currentRound/appState.training.totalRounds*100}%"></i></div><div class="grid grid-3" style="margin:16px 0">${kpi("Global loss",appState.training.loss.toFixed(3),"Latest")}${kpi("Model version",appState.training.version,"Active")}${kpi("Budget",`${appState.privacy.budgetUsed.toFixed(1)} ε`,"Consumed")}</div><div class="chart">${lineChart(convergence,600,220,"#0d9488","Training convergence")}</div>`,`<button class="btn small" data-nav="training">Details</button>`)}</div><div style="margin-top:16px">${card("Hospital Participation",hospitalTable(appState.hospitals.slice(0,8)))}</div>`;
}
function hospitalDashboard(){
 let h=appState.hospitals.find(x=>x.id===appState.currentUser.hospital)||appState.hospitals[0];
 let history=appState.predictions.filter(p=>p.hospital===h.id);
 return `<div class="page-head"><div><h1>${h.name}</h1><p>Hospital-specific federated learning workspace.</p></div><span class="status ${h.status}">${h.status}</span></div><div class="kpi-grid">${kpi("Local Records",h.records.toLocaleString(),"Partitioned locally")}${kpi("Trust Score",h.trust,"Hospital-specific")}${kpi("Assigned Group",`G-0${h.group+1}`,"Secure aggregation")}${kpi("Local AUROC",".778","Synthetic local demo")}${kpi("Predictions",history.length,"Generated locally")}${kpi("Certificate","Verified","Demonstration")}</div><div class="grid grid-2">${card("Local Training Readiness",`<div class="field"><label>Preprocessing status</label>${status(appState.dataset.preprocessed?"online":"review",appState.dataset.preprocessed?"Complete":"Pending")}</div><div class="progress"><i style="width:${appState.dataset.preprocessed?100:68}%"></i></div><div style="margin-top:16px"><strong>Data boundary</strong><p style="color:#718096">Patient records remain in this hospital partition. Only protected update aggregates leave the local environment.</p></div>`)}${card("Participation History",`<div class="table-wrap"><table class="table"><thead><tr><th>Round</th><th>Status</th></tr></thead><tbody>${h.history.slice(-6).map(x=>`<tr><td>${x.round}</td><td>${status("training",x.status)}</td></tr>`).join("")}</tbody></table></div>`)}</div>`;
}
function doctorDashboard(){
 let ps=appState.predictions.filter(p=>p.hospital==="H-001");
 let high=ps.filter(p=>p.category==="High").length,medium=ps.filter(p=>p.category==="Medium").length,low=ps.filter(p=>p.category==="Low").length;
 return `<div class="page-head"><div><h1>Clinical Overview</h1><p>30-day diabetic readmission risk assessment workspace.</p></div><button class="btn primary" data-nav="predictions">New assessment</button></div><div class="kpi-grid">${kpi("Total predictions",ps.length,"This hospital")}${kpi("High risk",high,"Requires follow-up")}${kpi("Medium risk",medium,"Monitor closely")}${kpi("Low risk",low,"Routine follow-up")}${kpi("Model version",appState.training.version,"Demonstration model")}${kpi("Confidence","Not formal","No clinical validation")}</div><div class="grid grid-2">${card("Risk Distribution",barChart([low,medium,high],["Low","Medium","High"]))}${card("Recent Assessments",ps.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Patient</th><th>Risk</th><th>Probability</th><th>Time</th></tr></thead><tbody>${ps.slice(0,6).map(p=>`<tr><td>${p.patient}</td><td>${status(p.category==="High"?"offline":p.category==="Medium"?"review":"online",p.category)}</td><td>${p.risk}%</td><td>${new Date(p.time).toLocaleDateString()}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No assessments generated yet</div>')}</div>`;
}
function privacyDashboard(){
 let alerts=appState.securityEvents.length+appState.attacks.filter(a=>a.status==="Completed").length;
 return `<div class="page-head"><div><h1>Security Overview</h1><p>Privacy posture and network security monitoring.</p></div><button class="btn" data-nav="security">Open security centre</button></div><div class="kpi-grid">${kpi("Privacy epsilon",`ε=${appState.privacy.epsilon}`,"Demonstration setting")}${kpi("Budget used",`${appState.privacy.budgetUsed.toFixed(1)} ε`,"Illustrative")}${kpi("Masked groups",`${appState.groups.filter(g=>g.status==="Complete").length}/${appState.groups.length}`,"No real cryptography")}${kpi("Security incidents",alerts,"Simulated events")}${kpi("Suspicious hospitals",appState.hospitals.filter(h=>h.trust<80).length,"Pending review")}${kpi("TLS status","Simulated","Backend required")}</div><div class="grid grid-2">${card("Privacy Budget",`<div class="privacy-meter"><i style="left:${Math.min(appState.privacy.budgetUsed/10*100,100)}%"></i></div><p>Illustrative cumulative epsilon exposure. Browser noise does not constitute a complete privacy accountant.</p>`)}${card("Recent Security Events",appState.securityEvents.length?appState.securityEvents.slice(0,5).map(e=>`<div class="alert-item"><div class="alert-dot"></div><div><strong>${e.type}</strong><div style="color:#718096;font-size:12px">${e.hospital||"Network"} • ${e.time}</div></div></div>`).join(""):'<div class="empty">No active incidents</div>')}</div>`;
}
function hospitalTable(rows){
 return `<div class="table-wrap"><table class="table"><thead><tr><th>Hospital ID</th><th>Hospital Name</th><th>Status</th><th>Group</th><th>Trust Score</th><th>Last Active</th><th>Actions</th></tr></thead><tbody>${rows.map(h=>`<tr data-hospital-row="${h.id}"><td>${h.id}</td><td>${h.name}</td><td>${status(h.status,h.status)}</td><td>G-${String(h.group+1).padStart(2,"0")}</td><td><div class="trustbar"><i style="width:${h.trust}%"></i></div><small>${h.trust}/100</small></td><td>${new Date(h.lastActive).toLocaleString()}</td><td><button class="btn small" data-hospital="${h.id}">View</button> ${requireRole("admin")?`<button class="btn small" data-toggle-hospital="${h.id}">${h.status==="online"?"Deactivate":"Activate"}</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
}

/* 8. HOSPITAL MANAGEMENT */
function hospitalsPage(){
 if(!requireRole("admin","hospital"))return "<div class='empty'>Access restricted</div>";
 if(appState.currentUser.role==="hospital"){let h=appState.hospitals.find(x=>x.id===appState.currentUser.hospital);return `<div class="page-head"><div><h1>Hospital Profile</h1><p>Your institution's federated participation details.</p></div></div><div class="grid grid-2">${card("Institution Details",`<strong>${h.name}</strong><p>${h.location} • ${h.id}</p><p>${h.email}</p><div class="grid grid-2">${kpi("Records",h.records.toLocaleString())}${kpi("Trust",h.trust+"/100")}</div>`)}${card("Connection & Data",`<p>Status: ${status(h.status,h.status)}</p><p>Digital certificate: ${h.certificate}</p><p>Dataset partition: <strong>${h.records.toLocaleString()} records</strong></p><p>Raw patient records never leave this partition.</p>`)}</div>`}
 let rows=appState.hospitals.filter(h=>(!appState.hospitalFilter||h.status===appState.hospitalFilter)&&(!appState.hospitalSearch||`${h.name} ${h.id}`.toLowerCase().includes(appState.hospitalSearch.toLowerCase())));
 return `<div class="page-head"><div><h1>Hospital Management</h1><p>Register and monitor demonstration hospitals.</p></div><button class="btn primary" id="registerHospital">Register hospital</button></div><div class="card" style="margin-bottom:16px"><div class="card-body"><div class="form-grid" style="grid-template-columns:1fr 180px"><div class="field"><label>Search</label><input id="hospitalSearch" value="${appState.hospitalSearch||""}" placeholder="Name or hospital ID"></div><div class="field"><label>Status</label><select id="hospitalFilter"><option value="">All statuses</option><option ${appState.hospitalFilter==="online"?"selected":""} value="online">Online</option><option ${appState.hospitalFilter==="offline"?"selected":""} value="offline">Offline</option></select></div></div></div></div>${card("Registered Hospitals",hospitalTable(rows),`<strong>${rows.length} hospitals</strong>`)}`;
}

/* 9. FEDERATED LEARNING ENGINE */
function trainingPage(){
 if(!can("training"))return "<div class='empty'>Access restricted</div>";
 let h=appState.hospitals.find(x=>x.id===appState.currentUser?.hospital);
 let isAdmin=requireRole("admin");
 let lossHistory=appState.training.history.length?appState.training.history.map(x=>x.loss):[.49,.48,.47,.46,.45,.44,.438];
 let localBody=`<div class="grid grid-3">${kpi("Dataset partition",h?h.records.toLocaleString():appState.dataset.records,"Records")}${kpi("Epochs","5","Per round")}${kpi("Local loss","0.421","Latest demonstration")}</div><div class="field"><label>Local training progress</label><div class="progress"><i style="width:${appState.training.progress}%"></i></div></div>`;
 let controls=isAdmin?`<button class="btn primary" id="startTrain" ${appState.training.running&&!appState.training.paused?"disabled":""}>${appState.training.running?"Resume":"Start training"}</button><button class="btn" id="pauseTrain" ${!appState.training.running||appState.training.paused?"disabled":""}>Pause</button><button class="btn" id="stopTrain" ${!appState.training.running?"disabled":""}>Stop</button><button class="btn" id="resetTrain">Reset</button><select id="speedSelect" class="btn"><option value="1500">Slow</option><option value="800" selected>Normal</option><option value="300">Fast</option></select>`:`<button class="btn primary" id="startLocal" ${h?.status==="offline"?"disabled":""}>Start local training</button>`;
 return `<div class="page-head"><div><h1>${isAdmin?"Federated Training Console":"Local Training"}</h1><p>${isAdmin?"Watch model distribution, local updates and robust aggregation live.":"Run a demonstration training job in your hospital partition."}</p></div><div>${controls}</div></div><div class="grid grid-2">${card("Round Execution",`<div style="display:flex;justify-content:space-between"><strong id="roundLabel">Round ${appState.training.currentRound} / ${appState.training.totalRounds}</strong><strong id="trainingStateLabel">${appState.training.running?(appState.training.paused?"Paused":"Running"):"Ready"}</strong></div><div class="progress" style="margin:10px 0"><i id="trainingProgressBar" style="width:${appState.training.currentRound/appState.training.totalRounds*100}%"></i></div><div class="grid grid-3"><div class="kpi"><div class="kpi-label">Model</div><div class="kpi-value" id="trainingModelVersion">${appState.training.version}</div><div class="kpi-sub">Active</div></div><div class="kpi"><div class="kpi-label">Global loss</div><div class="kpi-value" id="trainingGlobalLoss">${appState.training.loss.toFixed(3)}</div><div class="kpi-sub">Synthetic</div></div><div class="kpi"><div class="kpi-label">Participants</div><div class="kpi-value" id="trainingParticipants">${appState.hospitals.filter(x=>x.status==="online").length}</div><div class="kpi-sub">Connected</div></div></div>`)}${card("Local Partition",localBody)}</div><div class="grid grid-2" style="margin-top:16px">${card("Global Convergence",`<div class="chart" id="trainingChart">${lineChart(lossHistory,600,220,"#0d9488","Training loss")}</div>`)}${card("Live Training Terminal",`<div class="terminal" id="terminal">${(appState.training.terminal||["[SYSTEM] Federated simulator ready.","[NOTICE] Raw records remain in hospital partitions.","[SERVER] Awaiting training start."]).map(l=>`<div class="${l.includes("WARN")?"warn":l.includes("COMPLETE")?"ok":""}">${l}</div>`).join("")}</div>`)}</div>`;
}

/* 10. DIFFERENTIAL PRIVACY / 12 SECURE AGGREGATION / 11 ROBUST AGG */
function securityPage(){
 if(!requireRole("admin","privacy"))return "<div class='empty'>Access restricted</div>";
 let vals=[.742,.738,.731,.721], labels=["ε=8","ε=3","ε=1","Local"];
 return `<div class="page-head"><div><h1>Privacy & Security Centre</h1><p>Demonstration controls for privacy mechanisms and zero-trust monitoring.</p></div></div><div class="tabs"><button class="tab active" data-sec-tab="privacy">Differential Privacy</button><button class="tab" data-sec-tab="aggregation">Secure Aggregation</button><button class="tab" data-sec-tab="communication">Communication Security</button><button class="tab" data-sec-tab="access">Access Control</button></div><div id="securitySection"></div>`;
}
function renderSecuritySection(tab="privacy"){
 let el=document.getElementById("securitySection");if(!el)return;
 const vals=[.742,.738,.731,.721],labels=["ε=8","ε=3","ε=1","Local"];
 if(tab==="privacy"){
  let privacyLevel=appState.privacy.epsilon===1?"Strong":appState.privacy.epsilon===3?"Balanced":"Higher utility";
  let noiseLevel=appState.privacy.epsilon===1?"High":appState.privacy.epsilon===3?"Medium":"Low";
  el.innerHTML=`<div class="grid grid-2">${card("Differential Privacy Demonstration",`<div class="field"><label>Privacy epsilon (ε)</label><select id="epsilon"><option ${appState.privacy.epsilon===8?"selected":""}>8</option><option ${appState.privacy.epsilon===3?"selected":""}>3</option><option ${appState.privacy.epsilon===1?"selected":""}>1</option></select></div><p><strong>Privacy level:</strong> ${privacyLevel}</p><p>Lower epsilon represents stronger noise in this illustrative simulation.</p><div class="grid grid-3">${kpi("Clipping","C = 1.5","Gradient norm")}${kpi("Noise",noiseLevel,"Demonstration")}${kpi("Delta","1e-5","Configured")}</div><div class="disclaimer">This browser-only mechanism does not provide formal differential privacy guarantees or a production privacy accountant.</div>`)}${card("Privacy–Utility Analysis",`<div class="chart">${barChart(vals.map(v=>v*100),labels)}</div><small>Illustrative synthetic AUROC values (percent).</small>`)}</div>`;
  document.getElementById("epsilon")?.addEventListener("change",e=>{appState.privacy.epsilon=Number(e.target.value);appState.modelMetrics.auroc=appState.privacy.epsilon===1?.731:appState.privacy.epsilon===3?.738:.742;appState.training.auroc=appState.modelMetrics.auroc;saveState();addAudit(`Privacy epsilon changed to ${appState.privacy.epsilon}`,"privacy");renderSecuritySection("privacy")});
 }
 if(tab==="aggregation")el.innerHTML=`<div class="grid grid-2">${card("Custom Group Masking",`<p>Educational example: Hospital A = 5, B = 8, C = 4.</p><div class="grid grid-3">${kpi("Masks","+3 / −2 / −1","Deterministic demo")}${kpi("Masked values","8 / 6 / 3","True values hidden")}${kpi("Aggregate","17","Masks cancel")}</div><div class="disclaimer">This is a browser simulation, not real cryptography or secure multiparty computation.</div>`)}${card("Group Completion",`<div class="grid grid-1">${appState.groups.map(g=>`<div class="member"><span>G-${String(g.id).padStart(2,"0")}</span><span>${status(g.status==="Complete"?"online":"training",g.status)}</span></div>`).join("")}</div>`)}${card("FedAvg vs Coordinate-wise Median",`<div class="grid grid-2">${kpi("FedAvg","24.60","Mean of [5, 8, 4, 6, 100]")}${kpi("Median","6.00","Five-group outlier demo")}</div><small>Illustrative five-group aggregate comparison.</small>`)}</div>`;
 if(tab==="communication")el.innerHTML=`<div class="grid grid-2">${card("Communication Security",`<div class="table-wrap"><table class="table"><tbody><tr><td>TLS</td><td>${status("training","Simulated active")}</td></tr><tr><td>Digital signatures</td><td>${status("online","Verified in demo")}</td></tr><tr><td>Certificate status</td><td>${status("online","Valid demo certificates")}</td></tr><tr><td>Round ID</td><td>RN-${String(appState.training.currentRound).padStart(4,"0")}</td></tr><tr><td>One-time nonce</td><td>NX-${Date.now().toString(36).slice(-8).toUpperCase()}</td></tr></tbody></table></div><div class="disclaimer">Communication checks are simulated. Production requires a secure backend and cryptographic protocols.</div>`)}${card("System Health",`<div class="grid grid-2">${kpi("CPU","42%","Simulated")}${kpi("Memory","61%","Simulated")}${kpi("Network","18 MB/s","Simulated")}${kpi("Processes","7 active","Simulated")}</div>`)}</div>`;
 if(tab==="access")el.innerHTML=`${card("User Management",`<div class="table-wrap"><table class="table"><thead><tr><th>User</th><th>Role</th><th>Hospital</th><th>Session</th></tr></thead><tbody>${USERS.map(u=>`<tr><td>${u.name}</td><td>${u.role}</td><td>${u.hospital||"Network-wide"}</td><td>${status(appState.currentUser.email===u.email?"online":"offline",appState.currentUser.email===u.email?"Active":"Inactive")}</td></tr>`).join("")}</tbody></table></div><p class="disclaimer">Demo-only client-side authentication. Real authorization must be enforced by a backend.</p>`)}`;
}

/* 11. GROUPS */
function groupsPage(){
 if(!can("groups"))return "<div class='empty'>Access restricted</div>";
 let visible=appState.groups;
 if(appState.currentUser.role==="hospital"){let h=appState.hospitals.find(x=>x.id===appState.currentUser.hospital);visible=appState.groups.filter(g=>g.hospitals.includes(h.id))}
 return `<div class="page-head"><div><h1>${appState.currentUser.role==="hospital"?"My Group":"Group Management & Trust Scores"}</h1><p>Secure aggregation membership and suspicious-behaviour review.</p></div><button class="btn" id="reshuffle" ${requireRole("admin")?"":"disabled"}>Reshuffle groups</button></div><div class="grid grid-3">${visible.map(g=>`<div class="group-card"><h3>Group ${String(g.id).padStart(2,"0")}</h3>${g.hospitals.map(id=>{let h=appState.hospitals.find(x=>x.id===id);return `<div class="member"><span>${h.name}</span><strong>${h.trust}</strong></div>`}).join("")}<div style="margin-top:10px">${status(g.status==="Complete"?"online":"training",g.status)}</div></div>`).join("")}</div><div style="margin-top:16px">${card("Trust Score Monitoring",`<div class="table-wrap"><table class="table"><thead><tr><th>Hospital</th><th>Trust</th><th>Status</th><th>Actions</th></tr></thead><tbody>${(requireRole("admin")?appState.hospitals:appState.hospitals.filter(h=>h.id===appState.currentUser.hospital)).map(h=>`<tr><td>${h.name}</td><td><div class="trustbar"><i style="width:${h.trust}%"></i></div>${h.trust}</td><td>${status(h.trust<80?"review":"online",h.trust<80?"Human review":"Normal")}</td><td><button class="btn small" data-review="${h.id}" ${requireRole("privacy","admin")?"":"disabled"}>Review</button></td></tr>`).join("")}</tbody></table></div>`)}</div>`;
}

/* 12. ATTACK SIMULATOR */
function attacksPage(){
 if(!requireRole("admin","privacy"))return "<div class='empty'>Access restricted</div>";
 const scenarios=[["Model Poisoning","A hospital submits an abnormal model update."],["Extreme Gradient","An extremely large update is submitted."],["Replay Attack","An old update is reused."],["Unauthorized Hospital","An unregistered participant attempts to join."],["Hospital Dropout","A hospital disconnects during aggregation."]];
 const demoUpdates=[5,8,4,6,100],demoMean=demoUpdates.reduce((sum,value)=>sum+value,0)/demoUpdates.length,demoMedian=coordinateMedian(demoUpdates.map(value=>[value]))[0];
 return `<div class="page-head"><div><h1>Adversarial Resilience Lab</h1><p>Test how the federated network responds to malicious participants.</p></div></div><div class="grid grid-3">${scenarios.map((s,i)=>`<div class="card"><div class="card-body"><h3>${i+1}. ${s[0]}</h3><p style="color:#718096">${s[1]}</p><label>Attacker</label><select id="attacker-${i}" class="btn" style="width:100%;margin:8px 0">${appState.hospitals.map(h=>`<option value="${h.id}">${h.name}</option>`).join("")}</select><button class="btn primary" data-attack="${i}" style="width:100%">Start simulation</button></div></div>`).join("")}</div><div style="margin-top:16px">${card("Robustness Comparison",`<div class="grid grid-2">${card("FedAvg",demoUpdates.map(v=>`<div class="member"><span>Group aggregate update</span><strong>${v}</strong></div>`).join("")+`<p><strong>Mean:</strong> ${demoMean.toFixed(2)} (outlier affects average)</p>`)}${card("Coordinate-wise Median",demoUpdates.slice().sort((a,b)=>a-b).map(v=>`<div class="member"><span>Sorted update</span><strong>${v}</strong></div>`).join("")+`<p><strong>Median:</strong> ${demoMedian.toFixed(2)}</p>`)}</div><p style="color:#718096">Illustrative five-group values. Median also has limits when a majority of groups are malicious or coordinated.</p>`)}</div><div style="margin-top:16px">${card("Attack History",appState.attacks.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Scenario</th><th>Attacker</th><th>Result</th><th>Mitigation</th><th>Trust Change</th></tr></thead><tbody>${appState.attacks.slice(0,10).map(a=>`<tr><td>${a.scenario}</td><td>${a.attacker}</td><td>${status(a.detected?"review":"online",a.detected?"Detected":"Prevented")}</td><td>${a.mitigation}</td><td>${a.trustChange}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No attack simulations yet</div>')}</div>`;
}

/* 13. CLINICAL PREDICTION */
function predictionsPage(){
 if(!can("predictions"))return "<div class='empty'>Access restricted</div>";
 let ps=appState.predictions.filter(p=>appState.currentUser.role==="doctor"||appState.currentUser.role==="hospital"?p.hospital===appState.currentUser.hospital:p.hospital==="H-001");
 if(appState.currentUser.role==="admin"||appState.currentUser.role==="privacy")ps=appState.predictions;
 return `<div class="page-head"><div><h1>30-Day Readmission Risk Assessment</h1><p>AI-assisted risk estimation powered by the demonstration federated model.</p></div></div><div class="disclaimer" style="margin-bottom:16px">This AI-generated estimate is for demonstration and clinical decision-support research only. It is not a diagnosis or a substitute for professional medical judgement.</div><div class="grid grid-2">${card("Patient & Clinical Details",`<form id="predictionForm"><div class="form-grid"><div class="field"><label>Patient identifier (demo)</label><input name="patient" value="P-${String(Date.now()).slice(-6)}" required></div><div class="field"><label>Age</label><input name="age" type="number" min="18" max="100" value="68" required></div><div class="field"><label>Gender</label><select name="gender"><option>Female</option><option>Male</option><option>Other / unknown</option></select></div><div class="field"><label>Admission type</label><select name="admission"><option>Emergency</option><option>Urgent</option><option>Elective</option></select></div><div class="field"><label>Inpatient visits</label><input name="inpatient" type="number" min="0" value="2" required></div><div class="field"><label>Emergency visits</label><input name="emergency" type="number" min="0" value="1" required></div><div class="field"><label>Outpatient visits</label><input name="outpatient" type="number" min="0" value="1" required></div><div class="field"><label>Number of diagnoses</label><input name="diagnoses" type="number" min="1" value="7" required></div><div class="field"><label>Length of stay (days)</label><input name="stay" type="number" min="1" value="5" required></div><div class="field"><label>Previous admissions</label><input name="previous" type="number" min="0" value="1" required></div><div class="field"><label>Diabetes medication</label><select name="medication"><option>Yes</option><option>No</option></select></div><div class="field"><label>Insulin</label><select name="insulin"><option>Steady</option><option>Up</option><option>Down</option><option>No</option></select></div><div class="field"><label>HbA1c result</label><select name="hba1c"><option>&gt;8</option><option>&gt;7</option><option>Normal</option><option>Not measured</option></select></div><div class="field"><label>Discharge disposition</label><select name="disposition"><option>Home</option><option>Rehabilitation</option><option>Skilled nursing</option></select></div><div class="field"><label>Medical specialty</label><select name="specialty"><option>Internal Medicine</option><option>Cardiology</option><option>Endocrinology</option><option>Emergency Medicine</option></select></div><div class="field"><label>Procedures</label><input name="procedures" type="number" min="0" value="2"></div><div class="field full"><label>Medication change</label><select name="changed"><option>Changed</option><option>Unchanged</option></select></div></div><div style="display:flex;gap:8px"><button class="btn primary" type="submit">Generate risk estimate</button><button class="btn" type="button" id="samplePatient">Load sample</button><button class="btn" type="button" id="clearPrediction">Clear</button></div></form>`)}${card("Prediction Result",`<div id="predictionResult"><div class="empty">Generate an estimate to view simulated results.</div></div>`)}</div><div style="margin-top:16px">${card("Prediction History",ps.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Patient</th><th>Risk</th><th>Probability</th><th>Model</th><th>Timestamp</th></tr></thead><tbody>${ps.slice(0,10).map(p=>`<tr><td>${p.patient}</td><td>${status(p.category==="High"?"offline":p.category==="Medium"?"review":"online",p.category)}</td><td>${p.risk}%</td><td>${p.version}</td><td>${new Date(p.time).toLocaleString()}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">No prediction history</div>')}</div>`;
}

/* 14. DATASET MANAGEMENT */
function datasetsPage(){
 if(!can("datasets"))return "<div class='empty'>Access restricted</div>";
 let h=appState.hospitals.find(x=>x.id===(appState.currentUser.hospital||appState.dataset.partition));
 let partitions=requireRole("hospital")?[h]:appState.hospitals.slice(0,8);
 let partitionControl=requireRole("admin")?`<select class="btn" id="datasetPartition">${appState.hospitals.map(x=>`<option value="${x.id}" ${appState.dataset.partition===x.id?"selected":""}>${x.id} — ${x.name}</option>`).join("")}</select>`:"";
 return `<div class="page-head"><div><h1>Dataset Management</h1><p>Simulated UCI Diabetes 130-US Hospitals conceptual reference.</p></div><div style="display:flex;gap:8px">${partitionControl}<button class="btn primary" id="loadDataset">Load demo dataset</button></div></div><div class="kpi-grid">${kpi("Dataset","130-US Diabetes","Conceptual reference")}${kpi("Partition Records",h.records.toLocaleString(),"Hospital-owned")}${kpi("Features","48","Simulated")}${kpi("Missing values","2.1%","Illustrative")}${kpi("Duplicate records","18","Detected")}${kpi("Preprocessing",appState.dataset.preprocessed?"Complete":"Pending","Local only")}</div><div class="grid grid-2">${card("Hospital Partitions",`<div class="table-wrap"><table class="table"><thead><tr><th>Hospital</th><th>Records</th><th>Boundary</th></tr></thead><tbody>${partitions.map(x=>`<tr><td>${x.name}</td><td>${x.records.toLocaleString()}</td><td>${status("online","Local")}</td></tr>`).join("")}</tbody></table></div>`)}${card("Preprocessing Pipeline",`<div class="field"><label>Missing-value strategy</label><select id="missingStrategy"><option>Median / mode imputation</option><option>Exclude missing feature</option></select></div><div class="field"><label>Categorical encoding</label><select id="categoryEncoding"><option>Demonstration ordinal encoding</option><option>One-hot encoding</option></select></div><div class="field"><label>Feature selection</label><select id="featureSelection"><option>Top 24 features</option><option>All configured features</option></select></div><button class="btn primary" id="runPreprocess">${appState.dataset.preprocessed?"Re-run preprocessing":"Run preprocessing"}</button>`)} </div>`;
}

/* 15. ANALYTICS */
function analyticsPage(){
 if(!can("analytics"))return "<div class='empty'>Access restricted</div>";
 let loss=appState.training.history.length?appState.training.history.map(h=>h.loss):[.49,.47,.46,.448,.443,.438];
 let aurocs=[.721,.738,.742];
 let precision=(appState.modelMetrics.tp/(appState.modelMetrics.tp+appState.modelMetrics.fp)).toFixed(3);
 let recall=(appState.modelMetrics.tp/(appState.modelMetrics.tp+appState.modelMetrics.fn)).toFixed(3);
 return `<div class="page-head"><div><h1>Model Performance & Analytics</h1><p>Clearly identified synthetic demonstration metrics.</p></div><select class="btn" id="analyticsPrivacy"><option>All privacy levels</option><option>ε=8</option><option>ε=3</option><option>ε=1</option></select></div><div class="kpi-grid">${kpi("AUROC",appState.modelMetrics.auroc.toFixed(3),"Synthetic")}${kpi("AUPRC",appState.modelMetrics.auprc.toFixed(3),"Synthetic")}${kpi("Recall",appState.modelMetrics.recall.toFixed(3),"Calculated")}${kpi("Precision",appState.modelMetrics.precision.toFixed(3),"Calculated")}${kpi("F1",appState.modelMetrics.f1.toFixed(3),"Calculated")}${kpi("Specificity",(appState.modelMetrics.tn/(appState.modelMetrics.tn+appState.modelMetrics.fp)).toFixed(3),"Calculated")}</div><div class="grid grid-2">${card("Training Loss",`<div class="chart">${lineChart(loss,600,220,"#0d9488","Training loss")}</div>`)}${card("Model Comparison",`<div class="chart" id="modelComparisonChart">${barChart(aurocs.map(v=>v*100),["Local-only","FedAvg","Proposed"])}</div><small>Illustrative synthetic AUROC percentages.</small>`)}</div><div style="margin-top:16px">${card("Confusion Matrix",`<div class="grid grid-2"><div><table class="table"><tbody><tr><th></th><th>Predicted Negative</th><th>Predicted Positive</th></tr><tr><th>Actual Negative</th><td>${appState.modelMetrics.tn}</td><td>${appState.modelMetrics.fp}</td></tr><tr><th>Actual Positive</th><td>${appState.modelMetrics.fn}</td><td>${appState.modelMetrics.tp}</td></tr></tbody></table></div><div>${card("Derived Metrics",`<div class="grid grid-2">${kpi("Precision",precision,"Calculated")}${kpi("Recall",recall,"Calculated")}</div>`)}</div>`)}</div>`;
}

/* 16. REPORTS */
function reportsPage(){
 if(!can("reports"))return "<div class='empty'>Access restricted</div>";
 let reports=requireRole("doctor")?["Prediction report"]:requireRole("hospital")?["Hospital participation report","Prediction report","Federated training report"]:["Network performance report","Federated training report","Hospital participation report","Privacy report","Security incident report","Prediction report","Audit report"];
 return `<div class="page-head"><div><h1>Reports</h1><p>Generate printable and downloadable demonstration reports.</p></div></div><div class="grid grid-3">${reports.map((r,i)=>`<div class="card"><div class="card-body"><h3>${r}</h3><p style="color:#718096">MEDNEXUS AI branded report with simulation disclaimers.</p><div style="display:flex;gap:8px"><button class="btn primary small" data-report="${i}" data-format="csv">CSV</button><button class="btn small" data-report="${i}" data-format="print">Print / PDF</button></div></div></div>`).join("")}</div>`;
}

/* 17. AUDIT */
function auditPage(){
 if(!requireRole("admin","privacy"))return "<div class='empty'>Access restricted</div>";
 return `<div class="page-head"><div><h1>Audit Logs</h1><p>System-wide demonstration events and access history.</p></div><button class="btn" id="exportAudit">Export CSV</button></div><div class="card"><div class="card-body"><div class="form-grid"><div class="field"><label>Search</label><input id="auditSearch" placeholder="Search action or actor"></div><div class="field"><label>Type</label><select id="auditType"><option value="">All types</option><option>login</option><option>training</option><option>attack</option><option>action</option></select></div></div></div></div><div style="margin-top:16px">${card("Event Stream",`<div class="table-wrap"><table class="table" id="auditTable"><thead><tr><th>Timestamp</th><th>Action</th><th>Actor</th><th>Type</th></tr></thead><tbody>${appState.auditLogs.map(l=>`<tr><td>${new Date(l.time).toLocaleString()}</td><td>${l.action}</td><td>${l.actor}</td><td>${l.type}</td></tr>`).join("")}</tbody></table></div>`)}</div>`;
}

/* 18. NOTIFICATION CENTRE and binding render */
function renderPage(){
 let html="";
 switch(appState.currentPage){
  case "hospitals":html=hospitalsPage();break;
  case "training":html=trainingPage();break;
  case "groups":html=groupsPage();break;
  case "attacks":html=attacksPage();break;
  case "security":html=securityPage();break;
  case "predictions":html=predictionsPage();break;
  case "datasets":html=datasetsPage();break;
  case "analytics":html=analyticsPage();break;
  case "reports":html=reportsPage();break;
  case "audit":html=auditPage();break;
  default:html=overviewPage();
 }
 document.getElementById("content").innerHTML=html;
 bindPage();
 if(appState.currentPage==="security")renderSecuritySection();
}
function bindPage(){
 document.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{if(can(b.dataset.nav)){appState.currentPage=b.dataset.nav;render()}else toast("Access restricted")});
 document.querySelectorAll("[data-hospital]").forEach(b=>b.onclick=()=>{let h=appState.hospitals.find(x=>x.id===b.dataset.hospital);if(!h)return;openModal(h.name,`<div class="grid grid-2">${kpi("Hospital ID",h.id)}${kpi("Status",h.status)}${kpi("Trust Score",h.trust)}${kpi("Records",h.records.toLocaleString())}</div><p><strong>Location:</strong> ${h.location}</p><p><strong>Contact:</strong> ${h.email}</p><p><strong>Certificate:</strong> ${h.certificate}</p><p class="disclaimer">Simulated hospital. Raw patient records remain in the local partition.</p>`)});
 document.querySelectorAll("[data-toggle-hospital]").forEach(b=>b.onclick=()=>{if(!requireRole("admin"))return toast("Restricted action");let h=appState.hospitals.find(x=>x.id===b.dataset.toggleHospital);h.status=h.status==="online"?"offline":"online";h.lastActive=new Date().toISOString();addAudit(`Hospital ${h.status==="online"?"activated":"deactivated"}: ${h.name}`,"hospital");notify(`${h.name} is ${h.status}`,"hospital");saveState();renderPage()});
 if(appState.currentPage==="hospitals"){
  const filterHospitalRows=()=>{let q=(document.getElementById("hospitalSearch")?.value||"").toLowerCase(),statusFilter=document.getElementById("hospitalFilter")?.value||"";document.querySelectorAll("[data-hospital-row]").forEach(row=>{let h=appState.hospitals.find(x=>x.id===row.dataset.hospitalRow);row.hidden=!!(h&&((q&&!`${h.name} ${h.id}`.toLowerCase().includes(q))||(statusFilter&&h.status!==statusFilter)))})};
  document.getElementById("hospitalSearch")?.addEventListener("input",filterHospitalRows);
  document.getElementById("hospitalFilter")?.addEventListener("change",filterHospitalRows);
  document.getElementById("registerHospital")?.addEventListener("click",()=>{if(!requireRole("admin"))return toast("Restricted action");openModal("Register Hospital",`<form id="registerForm"><div class="form-grid"><div class="field"><label>Hospital name</label><input name="name" required></div><div class="field"><label>Hospital ID</label><input name="id" value="H-${String(appState.hospitals.length+1).padStart(3,"0")}" required></div><div class="field"><label>Contact email</label><input name="email" type="email" required></div><div class="field"><label>Location</label><input name="location" required></div><div class="field"><label>Data availability</label><select name="availability"><option>Available</option><option>Limited</option></select></div><div class="field"><label>Connection status</label><select name="status"><option>online</option><option>offline</option></select></div></div></form>`,`<button class="btn" data-modal-close>Cancel</button><button class="btn primary" id="submitHospital">Register</button>`);document.getElementById("submitHospital").onclick=()=>{if(!requireRole("admin"))return toast("Restricted action");let f=document.getElementById("registerForm");if(!f.reportValidity())return;let fd=new FormData(f),id=String(fd.get("id")).trim();if(appState.hospitals.some(h=>h.id.toLowerCase()===id.toLowerCase())){toast("Hospital ID already exists");return}let h={id,name:String(fd.get("name")).trim(),email:String(fd.get("email")).trim(),location:String(fd.get("location")).trim(),status:fd.get("status"),certificate:"Pending",records:3500,trust:90,group:appState.hospitals.length%5,malicious:false,dropped:false,lastActive:new Date().toISOString(),history:[{round:0,status:"Registered"}]};appState.hospitals.push(h);reshuffleGroups(false);addAudit(`Hospital registered: ${h.name}`,"hospital");notify(`${h.name} registered`,"hospital");closeModal();saveState();render()};});
 }
 if(appState.currentPage==="training")bindTraining();
 if(appState.currentPage==="groups"){
  document.getElementById("reshuffle")?.addEventListener("click",reshuffleGroups);
  document.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>{let id=b.dataset.review,h=appState.hospitals.find(x=>x.id===id);openModal("Hospital Incident Review",`<p>Review status for ${h?.name}.</p><div class="disclaimer">Abnormal behaviour is suspicious until confirmed by human review.</div>`,`<button class="btn" id="resolveIncident">Mark resolved</button><button class="btn primary" id="adjustTrust">Adjust trust</button>`);document.getElementById("resolveIncident").onclick=()=>{if(h)h.reviewStatus="resolved";closeModal();addAudit(`Hospital incident reviewed: ${h?.name}`,"security");notify("Incident marked resolved","security");render()};document.getElementById("adjustTrust").onclick=()=>{if(!requireRole("admin","privacy"))return toast("Restricted action");if(h)h.trust=Math.max(0,h.trust-5);saveState();closeModal();notify(`Trust score adjusted for ${h?.name}`,"security");render()}});
 }
 if(appState.currentPage==="security"){
  document.querySelectorAll("[data-sec-tab]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-sec-tab]").forEach(x=>x.classList.remove("active"));b.classList.add("active");renderSecuritySection(b.dataset.secTab)});
 }
 if(appState.currentPage==="attacks")bindAttacks();
 if(appState.currentPage==="predictions")bindPredictions();
 if(appState.currentPage==="datasets"){
 document.getElementById("datasetPartition")?.addEventListener("change",e=>{if(!requireRole("admin"))return toast("Restricted action");appState.dataset.partition=e.target.value;saveState();renderPage()});
 document.getElementById("loadDataset")?.addEventListener("click",()=>{appState.dataset.loaded=true;appState.dataset.preprocessed=false;saveState();notify("Simulated dataset loaded into the selected local partition","dataset");addAudit("Demo dataset loaded","dataset");renderPage()});
 document.getElementById("runPreprocess")?.addEventListener("click",()=>{appState.dataset.preprocessed=true;appState.dataset.preprocessing={missing:document.getElementById("missingStrategy").value,encoding:document.getElementById("categoryEncoding").value,features:document.getElementById("featureSelection").value,time:new Date().toISOString()};saveState();addAudit("Local preprocessing completed","dataset");notify("Preprocessing complete: "+appState.dataset.preprocessing.features,"dataset");render()});
 }
 if(appState.currentPage==="analytics")document.getElementById("analyticsPrivacy")?.addEventListener("change",e=>{let key=e.target.value,values=key==="ε=8"?[.744,.742,.742]:key==="ε=3"?[.721,.738,.742]:key==="ε=1"?[.695,.731,.742]:[.721,.738,.742];document.getElementById("modelComparisonChart").innerHTML=barChart(values.map(v=>v*100),["Local-only","FedAvg","Proposed"])});
 if(appState.currentPage==="reports")bindReports();
 if(appState.currentPage==="audit")bindAudit();
}

/* 9 continued - TRAINING CONTROLS */
let trainingTimer=null;
function bindTraining(){
 document.getElementById("speedSelect")?.addEventListener("change",e=>{appState.training.speedMs=Number(e.target.value);saveState()});
 document.getElementById("startTrain")?.addEventListener("click",()=>{if(!requireRole("admin"))return toast("Restricted action");if(appState.training.running&&appState.training.paused){appState.training.paused=false}else{appState.training.running=true;appState.training.paused=false}startTrainingLoop();addAudit(appState.training.currentRound?"Training resumed":"Federated training started","training");notify("Federated training started","training");render()});
 document.getElementById("pauseTrain")?.addEventListener("click",()=>{if(!requireRole("admin"))return;appState.training.paused=true;clearInterval(trainingTimer);trainingTimer=null;saveState();addAudit("Training paused","training");render()});
 document.getElementById("stopTrain")?.addEventListener("click",()=>{if(!requireRole("admin"))return;clearInterval(trainingTimer);trainingTimer=null;appState.training.running=false;appState.training.paused=false;saveState();addAudit("Training stopped","training");render()});
 document.getElementById("resetTrain")?.addEventListener("click",()=>{if(!requireRole("admin"))return;clearInterval(trainingTimer);trainingTimer=null;appState.training={running:false,paused:false,currentRound:0,totalRounds:30,progress:0,speed:1000,version:"v1.0.0",loss:.438,auroc:.742,history:[],speedMs:1000};saveState();addAudit("Training reset","training");render()});
 document.getElementById("startLocal")?.addEventListener("click",()=>{if(!requireRole("hospital"))return;appState.training.progress=Math.min(100,appState.training.progress+25);saveState();notify("Local training progress updated","training");render()});
}
function startTrainingLoop(){
 if(trainingTimer||appState.training.paused)return;
 if(!appState.training.terminal)appState.training.terminal=[];
 trainingTimer=setInterval(()=>{
  if(!appState.training.running||appState.training.paused)return;
  appState.training.progress+=10;
  if(appState.training.progress>=100){
   completeTrainingRound();
   appState.training.progress=0;
  }
  saveState();
  if(appState.currentPage==="training")updateTrainingLive();
 },appState.training.speedMs||1000);
}
function completeTrainingRound(){
 appState.training.currentRound++;
 let epsilon=appState.privacy.epsilon;
 let noise=epsilon===1?.010:epsilon===3?.006:.002;
 appState.training.loss=Math.max(.31,appState.training.loss-(.004+Math.random()*noise));
 appState.training.auroc=Math.min(.86,appState.training.auroc+(epsilon===1?.002:.004));
 appState.modelMetrics.auroc=appState.training.auroc;
 appState.modelMetrics.loss=appState.training.loss;
 appState.training.version=`v1.${appState.training.currentRound}`;
 const groupUpdates=appState.groups.map((g,index)=>{
  const participants=g.hospitals.map(id=>appState.hospitals.find(h=>h.id===id)).filter(h=>h&&h.status==="online");
  if(participants.length<2){g.status="Incomplete";g.completed=false;return null}
  g.status="Complete";g.completed=true;
  const compromised=participants.some(h=>h.suspiciousUpdate);
  return compromised?[100+index,100-index]:[.42+index*.008,.18+index*.006];
 }).filter(Boolean);
 const medianUpdate=coordinateMedian(groupUpdates);
 const fedAvgUpdate=groupUpdates.length?groupUpdates[0].map((_,i)=>groupUpdates.reduce((sum,v)=>sum+v[i],0)/groupUpdates.length):[];
 let rd={round:appState.training.currentRound,loss:appState.training.loss,auroc:appState.training.auroc,groupsParticipating:groupUpdates.length,medianUpdate,fedAvgUpdate};
 appState.training.history.push(rd);
 appState.training.terminal.push(`[ROUND ${String(appState.training.currentRound).padStart(2,"0")}] Global model distributed.`);
 appState.training.terminal.push(`[LOCAL] ${appState.hospitals.filter(h=>h.status==="online").length} hospitals trained locally; raw records stayed in partitions.`);
 appState.training.terminal.push(`[SERVER] DP-SGD demo noise applied (ε=${epsilon}).`);
 appState.training.terminal.push(`[SERVER] ${groupUpdates.length}/${appState.groups.length} groups participated; median update ${medianUpdate.map(x=>x.toFixed(3)).join(", ")||"unavailable"}.`);
 appState.training.terminal.push(`[SERVER] FedAvg comparison ${fedAvgUpdate.map(x=>x.toFixed(3)).join(", ")||"unavailable"}.`);
 appState.training.terminal.push(`[GROUP] Simulated mask cancellation complete (not production cryptography).`);
 appState.training.terminal.push(`[ROUND ${String(appState.training.currentRound).padStart(2,"0")}] COMPLETE`);
 appState.training.terminal=appState.training.terminal.slice(-40);
 reshuffleGroups(false);
 if(appState.training.currentRound>=appState.training.totalRounds){clearInterval(trainingTimer);trainingTimer=null;appState.training.running=false;appState.training.paused=false;notify("Federated training completed","training");addAudit("Training completed","training")}
 else addAudit(`Training round ${appState.training.currentRound} completed`,`training`);
 appState.privacy.budgetUsed=Math.min(10,appState.privacy.budgetUsed+.08);
 saveState();
}
function updateTrainingLive(){
 if(appState.currentPage!=="training")return;
 let roundLabel=document.getElementById("roundLabel"),stateLabel=document.getElementById("trainingStateLabel"),progressBar=document.getElementById("trainingProgressBar");
 if(roundLabel)roundLabel.textContent=`Round ${appState.training.currentRound} / ${appState.training.totalRounds}`;
 if(stateLabel)stateLabel.textContent=appState.training.running?(appState.training.paused?"Paused":"Running"):"Ready";
 if(progressBar)progressBar.style.width=`${Math.min(100,(appState.training.currentRound+appState.training.progress/100)/appState.training.totalRounds*100)}%`;
 let version=document.getElementById("trainingModelVersion"),loss=document.getElementById("trainingGlobalLoss"),participants=document.getElementById("trainingParticipants");
 if(version)version.textContent=appState.training.version;
 if(loss)loss.textContent=appState.training.loss.toFixed(3);
 if(participants)participants.textContent=appState.hospitals.filter(h=>h.status==="online").length;
 let chart=document.getElementById("trainingChart");
 if(chart&&appState.training.history.length)chart.innerHTML=lineChart(appState.training.history.map(round=>round.loss),600,220,"#0d9488","Training loss");
 let terminal=document.getElementById("terminal");
 if(terminal&&appState.training.terminal?.length)terminal.innerHTML=appState.training.terminal.map(line=>`<div class="${line.includes("WARN")?"warn":line.includes("COMPLETE")?"ok":""}">${line}</div>`).join("");
}

/* 10 - AGGREGATION / RESHUFFLE */
function coordinateMedian(vectors){
 if(!vectors.length)return[];
 return vectors[0].map((_,i)=>{let s=vectors.map(v=>v[i]).sort((a,b)=>a-b);let n=s.length;return n%2?s[Math.floor(n/2)]:((s[n/2-1]+s[n/2])/2)});
}
function reshapeArray(ids){let shuffled=[...ids];for(let i=shuffled.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}return shuffled}
function reshuffleGroups(notifyUser=true){let ids=reshapeArray(appState.hospitals.map(h=>h.id)),count=Math.ceil(ids.length/3);appState.groups=Array.from({length:count},(_,i)=>({id:i+1,hospitals:ids.slice(i*3,i*3+3),status:"Ready",completed:false,aggregates:[5,8,4]}));appState.groups.forEach((g,i)=>g.hospitals.forEach(id=>{let h=appState.hospitals.find(x=>x.id===id);if(h){h.group=i;h.history.push({round:appState.training.currentRound,status:"Group assigned"})}}));saveState();if(notifyUser){addAudit("Groups reshuffled","action");notify("Hospital groups reshuffled","training");render()}}

/* 12 ATTACKS */
function bindAttacks(){
 document.querySelectorAll("[data-attack]").forEach(b=>b.onclick=()=>{
  if(!requireRole("admin","privacy"))return toast("Restricted action");
  let i=Number(b.dataset.attack),names=["Model poisoning","Extreme gradient attack","Replay attack","Unauthorized hospital","Hospital dropout"];
  let id=document.getElementById(`attacker-${i}`).value,h=appState.hospitals.find(x=>x.id===id);
  const detected=true,trustChange=i===3?0:"-8";
  let mitigation=i===3?"Identity and certificate checks":"Coordinate-wise median / quarantine";
  if(i===4){h.dropped=true;h.status="offline";h.trust=Math.max(0,h.trust-8)}
  else if(i===0||i===1){h.suspiciousUpdate=true;h.trust=Math.max(0,h.trust-(i===1?12:8));h.history.push({round:appState.training.currentRound,status:"Security review"})}
  let attack={scenario:names[i],attacker:i===3?"UNREGISTERED-01":h.name,detected,status:"Completed",mitigation,trustChange,time:new Date().toISOString()};
  appState.attacks.unshift(attack);appState.securityEvents.unshift({type:names[i],hospital:attack.attacker,time:"Just now"});addAudit(`Attack simulation: ${names[i]}`,"attack");notify(`${names[i]} simulation completed`, "security");saveState();render();
 });
}

/* 16 CLINICAL MODEL */
function bindPredictions(){
 const form=document.getElementById("predictionForm");
 document.getElementById("clearPrediction")?.addEventListener("click",()=>{form.reset();form.querySelectorAll("input").forEach(input=>input.value="");document.getElementById("predictionResult").innerHTML='<div class="empty">Generate an estimate to view simulated results.</div>'});
 document.getElementById("samplePatient")?.addEventListener("click",()=>{form.elements.age.value=74;form.elements.inpatient.value=3;form.elements.emergency.value=2;form.elements.diagnoses.value=9;form.elements.stay.value=8;form.elements.previous.value=3;form.elements.hba1c.value=">8";toast("Sample patient loaded")});
 form?.addEventListener("submit",e=>{
  e.preventDefault();let fd=new FormData(form);
  let age=Number(fd.get("age")),inp=Number(fd.get("inpatient")),em=Number(fd.get("emergency")),diag=Number(fd.get("diagnoses")),stay=Number(fd.get("stay")),prev=Number(fd.get("previous"));
  let score=.18+age/100*.16+inp*.07+em*.09+diag*.018+stay*.012+prev*.08+(fd.get("hba1c")===">8"?.12:0)+(fd.get("medication")==="Yes"?.03:0)+(fd.get("admission")==="Emergency"?.05:0);
  let risk=Math.min(92,Math.round(score*100));let category=risk>=65?"High":risk>=40?"Medium":"Low";
  let hospital=appState.currentUser.hospital||"H-001",patient=fd.get("patient");let p={patient,risk,category,version:appState.training.version,time:new Date().toISOString(),hospital};
  appState.predictions.unshift(p);addAudit("Prediction generated","prediction",appState.currentUser.name);notify(`${category} risk estimate generated for ${patient}`,"prediction");saveState();
  document.getElementById("predictionResult").innerHTML=`<div class="risk-ring" style="background:conic-gradient(${category==="High"?"#dc2626":category==="Medium"?"#f59e0b":"#16a34a"} 0 ${risk}%,#edf0f4 ${risk}% 100%)"><div><strong style="font-size:24px">${risk}%</strong><br>${category} risk</div></div><p><strong>Model:</strong> ${p.version} (demonstration)</p><p><strong>Confidence:</strong> Illustrative uncertainty ±8%</p><h4>Key contributing factors</h4><div class="member"><span>Prior inpatient visits</span><strong>${inp}</strong></div><div class="member"><span>Emergency visits</span><strong>${em}</strong></div><div class="member"><span>Diagnoses</span><strong>${diag}</strong></div><div class="member"><span>Length of stay</span><strong>${stay} days</strong></div><p><strong>Suggested follow-up consideration:</strong> ${category==="High"?"Prioritize coordinated post-discharge follow-up and medication reconciliation.":category==="Medium"?"Schedule routine post-discharge outreach and monitor warning signs.":"Maintain standard follow-up procedures."}</p><div style="display:flex;gap:8px;margin-top:12px"><button class="btn small" data-prediction-export="csv">Export CSV</button><button class="btn small" data-prediction-export="print">Print / Save PDF</button></div>`;
 });
}

/* 17. REPORT GENERATION */
function bindReports(){
 document.querySelectorAll("[data-report]").forEach(b=>b.onclick=()=>{
  let reports=requireRole("doctor")?["Prediction report"]:requireRole("hospital")?["Hospital participation report","Prediction report","Federated training report"]:["Network performance report","Federated training report","Hospital participation report","Privacy report","Security incident report","Prediction report","Audit report"];
  let title=reports[Number(b.dataset.report)];
  if(b.dataset.format==="csv"){let csv="MEDNEXUS AI Report\n"+title+"\nGenerated,"+new Date().toISOString()+"\nMetric,Value\nAUROC,"+appState.modelMetrics.auroc+"\nPrivacy epsilon,"+appState.privacy.epsilon+"\nHospitals,"+appState.hospitals.length+"\nDisclaimer,Simulation-only data";downloadCSV(csv,title.replace(/\s+/g,"-").toLowerCase())}
  else printReport(title);
  addAudit(`Report exported: ${title}`,"report");notify(`${title} exported`,"report");
 });
}
function downloadCSV(text,name){let blob=new Blob([text],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`mednexus-${name}.csv`;a.click();URL.revokeObjectURL(a.href)}
function printReport(title){let w=window.open("","_blank","width=900,height=700");if(!w)return toast("Allow pop-ups to print this report");w.document.write(`<html><head><title>${title}</title><style>body{font-family:Arial;padding:40px;color:#172b4d}.brand{border-bottom:3px solid #0d9488;padding-bottom:10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}.disclaimer{background:#fff7e6;padding:12px}</style></head><body><div class="brand"><h1>MEDNEXUS AI</h1><strong>${title}</strong></div><p>Generated: ${new Date().toLocaleString()}</p><table><tr><th>Metric</th><th>Value</th></tr><tr><td>Registered hospitals</td><td>${appState.hospitals.length} simulated</td></tr><tr><td>Global AUROC</td><td>${appState.modelMetrics.auroc}</td></tr><tr><td>Privacy epsilon</td><td>${appState.privacy.epsilon}</td></tr><tr><td>Training round</td><td>${appState.training.currentRound}</td></tr></table><p class="disclaimer">This report contains synthetic demonstration data. The browser implementation is not a trained clinical model and should not be used for clinical decisions.</p><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()}

/* 18. AUDIT EXPORT */
function bindAudit(){
 document.getElementById("exportAudit")?.addEventListener("click",()=>{let csv="Timestamp,Action,Actor,Type\n"+appState.auditLogs.map(l=>`${l.time},"${l.action}",${l.actor},${l.type}`).join("\n");downloadCSV(csv,"audit");addAudit("Audit report exported","report")});
 document.getElementById("auditSearch")?.addEventListener("input",filterAudit);
 document.getElementById("auditType")?.addEventListener("change",filterAudit);
}
function filterAudit(){let q=(document.getElementById("auditSearch")?.value||"").toLowerCase(),type=document.getElementById("auditType")?.value||"";let rows=appState.auditLogs.filter(l=>(!type||l.type===type)&&(!q||`${l.action} ${l.actor}`.toLowerCase().includes(q)));let tbody=document.querySelector("#auditTable tbody");if(tbody)tbody.innerHTML=rows.map(l=>`<tr><td>${new Date(l.time).toLocaleString()}</td><td>${l.action}</td><td>${l.actor}</td><td>${l.type}</td></tr>`).join("")}

/* 20. INITIALIZATION */
document.addEventListener("click",e=>{
 let modalClose=e.target.closest("[data-modal-close]");
 if(modalClose)closeModal();
});
render();
if(appState.training.running&&!appState.training.paused)startTrainingLoop();
