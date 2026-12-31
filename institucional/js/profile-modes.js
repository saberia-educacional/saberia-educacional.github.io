// A designação de gestão e o vínculo acadêmico são independentes.
// Não cria novos UIDs, não muda a função global e não duplica memberships.
export function managerDesignation(inst,scope,institutionId,uid){
 return !!uid&&!!institutionId&&inst?.status==='aprovado'&&inst.resetLock==null&&inst.managerUserId===uid&&scope?.institutionId===institutionId&&scope.managerUserId===uid;
}
export function ownMembership(member,institutionId,uid){
 return member?.institutionId===institutionId&&member.userId===uid&&member.status==='ativo';
}
export function institutionModes(inst,scope,member,institutionId,uid){
 const modes=[];
 if(managerDesignation(inst,scope,institutionId,uid))modes.push('gestor');
 if(ownMembership(member,institutionId,uid)&&member.memberRole==='professor'&&inst?.status==='aprovado'&&inst.resetLock==null)modes.push('professor');
 return modes;
}
export function institutionalRoleLabel(member,inst){
 if(member?.status==='ativo'&&inst?.managerUserId===member.userId){
  return member.memberRole==='professor'?'Gestor institucional + Professor':'Gestor institucional';
 }
 return ({professor:'Professor',estudante:'Estudante',responsavel:'Responsável',profissional:'Profissional',gestor:'Gestor institucional'})[member?.memberRole]||'Membro';
}
// Somente gestor designado sobre o próprio vínculo ou administrador geral.
// As regras do Firestore revalidam todas as condições no servidor.
export async function changeManagerTeachingRole({db,sdk,actorUid,actorAdmin,institutionId,managerUid,enable,assertSession}){
 const {doc,runTransaction,serverTimestamp}=sdk;
 if(!actorUid||!institutionId||!managerUid||typeof enable!=='boolean'||(!actorAdmin&&actorUid!==managerUid))throw Error('Operação restrita ao gestor designado ou ao administrador geral.');
 assertSession();
 return runTransaction(db,async tx=>{
  assertSession();
  const userRef=doc(db,'users',actorUid),institutionRef=doc(db,'institutions',institutionId),scopeRef=doc(db,'institution_manager_scopes',managerUid),memberRef=doc(db,'institution_memberships',institutionId+'_'+managerUid);
  const [u,i,s,m]=await Promise.all([tx.get(userRef),tx.get(institutionRef),tx.get(scopeRef),tx.get(memberRef)]);
  assertSession();
  const user=u.exists()?u.data():null,inst=i.exists()?i.data():null,scope=s.exists()?s.data():null,member=m.exists()?m.data():null;
  if(user?.status!=='aprovado'||(actorAdmin?user.role!=='admin_geral':actorUid!==managerUid||user.role==='admin_geral'))throw Error('Conta não autorizada.');
  if(!managerDesignation(inst,scope,institutionId,managerUid)||!ownMembership(member,institutionId,managerUid))throw Error('Designação ou vínculo institucional não está ativo. Confira a instituição e a designação do gestor.');
  if(!['gestor','professor'].includes(member.memberRole))throw Error('O vínculo atual utiliza outro perfil. Solicite ao Administrador Geral a revisão do cadastro.');
  const role=enable?'professor':'gestor';
  if(member.memberRole!==role)tx.update(memberRef,{memberRole:role,updatedAt:serverTimestamp()});
  return {institutionId,managerUid,role,changed:member.memberRole!==role};
 });
}
