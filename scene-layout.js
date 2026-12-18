// The model dimensions also set the scale of the four navigation marks.
// x, z, scaleX, scaleY, yaw, scaleZ.
export const HOME_TRANSFORMS=[
 [-5.24,.71,1,.87,.39,1],
 [-1.64,-.53,1.005,1,.11,1.024],
 [2.21,-1.35,.885,1.085,-.265,.947]
];

// The outside pair sits closer to the eye. Offset the paper a little farther
// back so its low profile reads at the same height as the raised blocks.
export function homePose(index,width,height=844){
 const f=HOME_TRANSFORMS[index];
 if(width<height)return {
   x:[-1.06,.97,.88][index],z:[-1.2,5.06,10.28][index],
   r:[.20,.01,-.10][index],s:[.96,.83,.91][index]
 };
 return {x:f[0],z:f[1],r:f[4],s:[.81,.845,.95][index]};
}
