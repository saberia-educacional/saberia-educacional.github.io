export function bindSchedule(root,state,api){
  root.querySelector("#addLesson")?.addEventListener("click",()=>api.openLesson());
  root.querySelector("#generateBtn")?.addEventListener("click",()=>api.generate());
  const grid=root.querySelector("#scheduleGrid");
  if(!grid)return;
  let dragged=null;
  grid.querySelectorAll("[data-cell]").forEach(cell=>{
    cell.addEventListener("click",e=>{
      if(e.target.closest(".lesson")||!api.canEdit())return;
      const [day,slot]=cell.dataset.cell.split(":").map(Number);
      api.openLesson(null,{day,slot});
    });
    cell.addEventListener("dragover",e=>{if(!api.canEdit()||!dragged)return;e.preventDefault();cell.classList.add("drop-hover")});
    cell.addEventListener("dragleave",()=>cell.classList.remove("drop-hover"));
    cell.addEventListener("drop",e=>{
      e.preventDefault();cell.classList.remove("drop-hover");
      if(!api.canEdit()||!dragged)return;
      const [day,slot]=cell.dataset.cell.split(":").map(Number);
      const lesson=state.lessons.find(x=>x.id===dragged);
      if(lesson)api.commit(()=>Object.assign(lesson,{day,slot}),"Aula reposicionada.");
      dragged=null;
    });
  });
  grid.querySelectorAll("[data-lesson]").forEach(el=>{
    el.draggable=api.canEdit();
    el.addEventListener("dragstart",e=>{
      if(!api.canEdit()){e.preventDefault();return;}
      dragged=el.dataset.lesson;
      e.dataTransfer?.setData("text/plain",dragged);
    });
    el.addEventListener("dragend",()=>dragged=null);
    const edit=()=>{if(api.canEdit())api.openLesson(state.lessons.find(x=>x.id===el.dataset.lesson))};
    el.addEventListener("dblclick",edit);
    el.querySelector("[data-remove]")?.addEventListener("click",e=>{
      e.stopPropagation();if(!api.canEdit())return;
      if(confirm("Excluir esta aula?"))api.commit(()=>{state.lessons=state.lessons.filter(x=>x.id!==el.dataset.lesson)},"Aula excluída.");
    });
    el.querySelector("[data-edit-lesson]")?.addEventListener("click",e=>{e.stopPropagation();edit()});
  });
}
