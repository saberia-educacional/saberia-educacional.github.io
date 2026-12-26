export const KEY="saberia_horarios_v1";
const empty={teachers:[],classes:[],subjects:[],slots:[{name:"1ª aula",start:"07:30",end:"08:20"},{name:"2ª aula",start:"08:20",end:"09:10"},{name:"3ª aula",start:"09:10",end:"10:00"},{name:"Intervalo",start:"10:00",end:"10:20",break:true},{name:"4ª aula",start:"10:20",end:"11:10"},{name:"5ª aula",start:"11:10",end:"12:00"}],days:["Segunda","Terça","Quarta","Quinta","Sexta"],lessons:[],curriculum:null,spaces:[],requireSpaces:false};
export function load(){try{return {...empty,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch{return structuredClone(empty)}}
export function save(data){localStorage.setItem(KEY,JSON.stringify(data))}
export function defaults(){return structuredClone(empty)}
