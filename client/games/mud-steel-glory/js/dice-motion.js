/* A short throw within each die's own button. The engine result stays in
   the accessible label and the printed face throughout the throw. */
(function (root) {
  "use strict";
  var ns = "http://www.w3.org/2000/svg";
  var preference = root.matchMedia("(prefers-reduced-motion: reduce)");
  var cache = {};
  function dot(a,b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
  function sub(a,b) { return a.map(function (v,i) { return v-b[i]; }); }
  function cross(a,b) { return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; }
  function scale(a,k) { return a.map(function (v) { return v*k; }); }
  function unit(a) { return scale(a,1/Math.sqrt(dot(a,a))); }

  // Group coplanar hull vertices into outward-facing polygons once per shape.
  function hull(points) {
    var faces=[], seen={};
    points.forEach(function (a,i) {
      points.forEach(function (b,j) {
        if (j<=i) return;
        points.forEach(function (c,k) {
          if (k<=j) return;
          var normal=cross(sub(b,a),sub(c,a));
          if (dot(normal,normal)<1e-8) return;
          normal=unit(normal);
          if (dot(normal,a)<0) normal=scale(normal,-1);
          var ids=[];
          if (points.some(function (p,h) {
            var side=dot(normal,sub(p,a));
            if (Math.abs(side)<1e-6) ids.push(h);
            return side>1e-6;
          }) || seen[ids]) return;
          seen[ids]=true;
          var center=scale(normal,dot(normal,a)), u=unit(sub(a,center)), v=cross(normal,u);
          function angle(id) { return Math.atan2(dot(points[id],v),dot(points[id],u)); }
          ids.sort(function (l,r) { return angle(l)-angle(r); });
          faces.push({ids:ids,center:center});
        });
      });
    });
    return faces;
  }
  function mesh(n) {
    if (cache[n]) return cache[n];
    var pts=[], phi=(1+Math.sqrt(5))/2;
    [-1,1].forEach(function (x) {
      if (n===8) pts.push([x,0,0],[0,x,0],[0,0,x]);
      [-1,1].forEach(function (y) {
        if (n===4) pts.push([x,y,x*y]);
        if (n===6) pts.push([x,y,1],[x,y,-1]);
        if (n===12 || n===20) pts.push([0,x,y*phi],[x,y*phi,0],[y*phi,0,x]);
      });
    });
    // The d10 is the polar dual of a pentagonal antiprism.
    if (n===10) for (var i=0;i<10;i++) pts.push([Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5),i % 2 ? .5 : -.5]);
    if (n===10 || n===12) pts=hull(pts).map(function (f) { return scale(f.center,1/dot(f.center,f.center)); });
    var radius=Math.max.apply(null,pts.map(function (p) { return Math.sqrt(dot(p,p)); }));
    pts=pts.map(function (p) { return scale(p,46/radius); });
    return cache[n]={points:pts,faces:hull(pts)};
  }
  function node(tag,parent) {
    var el=document.createElementNS(ns,tag);
    parent.append(el);
    return el;
  }
  function solid(svg,die) {
    var model=mesh(die.sides), group=node("g",svg);
    group.setAttribute("class","die-solid");
    var panels=model.faces.map(function (face,i) {
      var panel=node("g",group), shape=node("polygon",panel), ink=node("text",panel);
      ink.textContent=1+(die.value-1+i)%die.sides;
      ink.setAttribute("font-size",die.sides>=12?16:20);
      return {face:face,shape:shape,ink:ink,panel:panel};
    });
    return function (spin,bank,lift,blend) {
      var c=Math.cos(spin), s=Math.sin(spin), u=Math.cos(bank), v=Math.sin(bank);
      function turn(p) {
        var y=p[1]*c-p[2]*s, z=p[1]*s+p[2]*c;
        return [p[0]*u+z*v,y,z*u-p[0]*v];
      }
      var pts=model.points.map(turn);
      group.setAttribute("opacity",1-blend);
      group.setAttribute("transform","translate(50 "+(50-lift)+")");
      panels.forEach(function (p) {
        var f=p.face.ids, a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        var normal=unit(cross(sub(b,a),sub(d,a)));
        p.panel.style.display=normal[2]>0?"":"none";
        if (normal[2]<=0) return;
        var light=Math.max(0,dot(normal,[-.38,-.55,.74]));
        p.shape.setAttribute("points",f.map(function (i) { return pts[i][0].toFixed(2)+","+pts[i][1].toFixed(2); }).join(" "));
        p.shape.style.fill="hsl(40 49% "+(60+light*35)+"%)";
        var mid=turn(p.face.center), axis=unit(sub(b,a)), up=cross(normal,axis);
        p.ink.setAttribute("transform","matrix("+[axis[0],axis[1],up[0],up[1],mid[0],mid[1]].join(" ")+")");
      });
    };
  }

  function roll(button,die,index,watch) {
    var svg=button.querySelector("svg"), face=svg.querySelector(".die-print");
    var dash=root.MSGDash, delay=Math.min(index,5)*21;
    var sign=die.id%2?1:-1, start, draw, hit=0;
    var beats=[192,324,402], strength=[1,.51,.22];
    function impact(i) {
      if (!dash || index>=5 || watch) return;
      dash.sfx.impact(die.sides,strength[i]);
      if (!index && !i) dash.buzz(9);
    }
    function still() { return preference.matches || root.MSG_REDUCED; }
    function finish() {
      button.classList.remove("tumble");
      face.removeAttribute("transform");
      face.removeAttribute("opacity");
      var group=svg.querySelector(".die-solid");
      if (group) group.remove();
    }
    function frame(now) {
      if (!button.isConnected) return;
      if (still() || button.classList.contains("held")) {
        if (!start && still() && !index) impact(0);
        finish(); return;
      }
      if (start==null) {
        start=now+delay;
        draw=solid(svg,die);
      }
      var t=Math.max(0,now-start);
      if (t>=490) { finish(); return; }
      if (t>=beats[hit]) impact(hit++);
      var lift=0;
      if (t<192) lift=17*(1-(t/192)**2);
      else if (t<402) {
        var second=t>=324, f=second?(t-324)/78:(t-192)/132;
        lift=(second?2.7:8)*4*f*(1-f);
      }
      var spin=(1-Math.min(1,t/402))**1.45;
      var blend=Math.max(0,Math.min(1,(t-298)/90));
      draw(spin*(7.9+die.sides*.08),sign*(spin*(4.4+die.id*.13)+.26),lift,blend);
      face.setAttribute("opacity",blend);
      var tilt=sign*(t<402?spin*40:3*Math.sin((t-402)*Math.PI/88));
      face.setAttribute("transform","translate(0 "+(-lift)+") rotate("+tilt+" 50 85)");
      root.requestAnimationFrame(frame);
    }
    if (!still()) {
      button.classList.add("tumble");
      face.setAttribute("opacity",0);
    }
    root.requestAnimationFrame(frame);
  }
  root.MSGDice={roll:roll};
})(window);
