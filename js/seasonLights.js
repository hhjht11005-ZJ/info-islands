// 每顆彩燈的亮心與光暈在同一個點精靈中繪製，不使用即時點光源。
export function lights(T,parent,positions,colors,size,uniforms) {
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new T.Float32BufferAttribute(colors.flatMap(c=>new T.Color(c).toArray()),3));
  const points=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{...uniforms,size:{value:size}},vertexColors:true,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,size,night,screen;
      varying vec3 tint;
      varying float shine;
      void main(){
        tint=color;
        shine=.8+.2*sin(time*2.+dot(position,vec3(.7,1.,.5)));
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(screen*size*projectionMatrix[1][1]*length(modelMatrix[0].xyz)/max(1.,-eye.z),5.,54.);
      }`,
    fragmentShader:`
      uniform float night;
      varying vec3 tint;
      varying float shine;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float core=1.-smoothstep(.21,.33,r);
        float halo=pow(max(0.,1.-r),2.)*(.38+night);
        gl_FragColor=vec4(mix(tint,vec3(1.),.45*night*core),max(core,halo)*shine);
      }`
  }));
  parent.add(points);
  return points;
}
