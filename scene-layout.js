// Refit toward the brighter home reference composition.
// x, z, scaleX, scaleY, rotationY, scaleZ.
export const HOME_TRANSFORMS=[
 [-4.18,-.34,1.045,.87,.42,.96],
 [0,-.22,1.025,1,-.645,1.025],
 [4.18,-.37,1.075,1.085,-.31,.965]
];

// Same objects, different spatial composition; mobile order is top to bottom.
export function homePose(index,width,height=844){
 const f=HOME_TRANSFORMS[index];
 if(width<=760)return {x:0,z:[.15,7.18,13.5][index],r:[.18,-.28,0][index],s:height<720?[.76,.63,.75][index]:[.957,.79,.85][index]};
 return {x:f[0],z:f[1]+[.50,.78,.68][index],r:f[4],s:[.84,.72,.82][index]};
}
