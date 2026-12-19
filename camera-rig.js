// Parallel projection keeps all four samples at the same viewing angle.
// Display scale comes from the screen slots, independent of camera distance.
export const depthSlope=.6,verticalSlope=.8;
export function fitStudioCamera(camera,width,height){
 const aspect=width/Math.max(1,height);
 const half=aspect<1?Math.max(10,1.9/aspect):Math.max(4.2,7.1/aspect);
 camera.top=half;camera.bottom=-half;
 camera.left=-half*aspect;camera.right=half*aspect;
 camera.position.set(0,depthSlope,verticalSlope).multiplyScalar(32);
 camera.lookAt(0,0,0);
 camera.updateProjectionMatrix();
 camera.updateMatrixWorld(true);
}
