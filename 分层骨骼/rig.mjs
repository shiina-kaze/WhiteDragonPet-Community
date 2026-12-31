// Rest coordinates are those of the 1122 × 1402 hoodie master.
// R and L are the character's own right and left. A bone's angle is local to its parent.
export const bones = {
  hips:[null,523,958], chest:['hips',524,878], neck:['chest',528,565],
  head:['neck',521,515], curl:['head',489,133],
  gaze:['head',510,410], jaw:['head',517,475],
  tail1:['hips',660,954], tail2:['tail1',810,946], tail3:['tail2',911,828],
  charm:['hips',655,962]
};
for(const side of ['R','L']){
  const r = side==='R';
  const set = (id,parent,x,y)=>{bones[id+side]=[parent,x,y]};
  set('wing','chest',r?398:678,627);
  set('fan','wing'+side,r?324:762,584);
  set('shoulder','chest',r?414:665,623);
  set('elbow','shoulder'+side,r?343:713,780);
  set('wrist','elbow'+side,r?318:723,885);
  set('thigh','hips',r?446:602,984);
  set('knee','thigh'+side,r?444:622,1093);
  set('shoe','knee'+side,r?439:641,1204);
  set('cord','chest',r?481:571,580);
  set('bead','cord'+side,r?467:564,688);
  set('eye','head',r?438:578,r?429:396);
}
