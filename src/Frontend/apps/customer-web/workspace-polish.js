/* Inspo composition study: quieter hierarchy within DEKOVINO's existing tokens. */
const polishManageBefore=wfManage;
wfManage=function(){
 polishManageBefore();
 const grid=main.querySelector('.management-grid');
 if(!grid)return;
 grid.classList.add('management-sections');
 const sections=[...grid.children];
 sections.forEach((section,index)=>{
  const heading=section.querySelector('h2');
  if(!heading)return;
  const details=document.createElement('details');
  details.className='management-section';
  const key='dk-management-open-'+heading.textContent;
  details.open=sessionStorage.getItem(key)==='true'||(index===0&&sessionStorage.getItem(key)===null);
  details.addEventListener('toggle',()=>sessionStorage.setItem(key,String(details.open)));
  const summary=document.createElement('summary');
  const title=document.createElement('h2');title.textContent=heading.textContent;
  summary.append(title);
  const icon=document.createElement('span');icon.dataset.icon='ChevronDown';icon.setAttribute('aria-hidden','true');summary.append(icon);
  heading.remove();section.before(details);details.append(summary,section);
 });
 spaceIcons(grid);
};
const polishShellBefore=wfShell;
wfShell=function(title,body,role='customer'){
 polishShellBefore(title,body,role);
 const nav=main.querySelector('.workflow-nav');
 const hash=location.hash;
 const links=[...nav.querySelectorAll('a')];
 const selected=links.filter(a=>hash===a.hash||hash.startsWith(a.hash+'/')).sort((a,b)=>b.hash.length-a.hash.length)[0];
 links.forEach(a=>a.removeAttribute('aria-current'));
 if(selected)selected.setAttribute('aria-current','page');
};
const polishRouteBefore=route;
window.removeEventListener('hashchange',polishRouteBefore);
route=function(){polishRouteBefore()};
window.addEventListener('hashchange',route);route();
