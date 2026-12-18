// The model dimensions also set the scale of the four navigation marks.
// x, z, scaleX, scaleY, yaw, scaleZ.
export const HOME_TRANSFORMS=[
 [-5.24,.71,1,.87,.39,1],
 [-1.47,-.53,1.005,1,.11,1.024],
 [2.44,-.37,.885,1.085,-.235,.947]
];

// Place the two inner objects on a shallow arc. Account for the extra
// height of the blocks and for the eye-level change in portrait.
export function homePose(index,width,height=844){
 const f=HOME_TRANSFORMS[index];
 if(width<height)return {
   x:[-.67,.69,.59][index],z:[-1.2,5.27,10.10][index],
   r:[.20,.01,-.14][index],s:[.96,.83,.80][index]
 };
 return {x:f[0],z:f[1],r:f[4],s:[.81,.845,.79][index]};
}

// Fan the sheets around their common centre. As they approach the dock
// bring them back into the same footprint as the other plan symbols.
export function posePaper(model,open=0,fold=0){
 const [back,front]=model.children;
 const dx=.09+.22*(1-fold),dz=.09+.20*(1-fold);
 back.position.x=-dx;
 back.position.z=-dz;
 front.position.x=dx+open*.17;
 front.position.z=dz-open*.10;
 front.rotation.y=.042+open*.16;
}
