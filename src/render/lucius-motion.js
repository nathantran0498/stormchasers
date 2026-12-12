import { CHAMPION_ACTION_ROWS as A, CHAMPION_FRAME_COUNT } from './champion-animation.js';

// Keep the strike pose tied to simulation release rather than playback speed.
export function clausePose(unit,time,row,event,age,stride,pig){
  const phase=stride/CHAMPION_FRAME_COUNT;
  const form=unit.ascension;
  const hover=form ? Math.min(1,(time-form.start)/.28,(form.end-time)/.3) : 0;
  const lift=hover*(15+3*Math.sin(time*4));
  const pose=(sheetRow,position,advance=0,motion=false,count=motion?4:5)=>{
    const f=position%1;
    return {row:sheetRow,position:Math.floor(position)+f*f*(3-2*f),advance,motion,count,lift};
  };
  if(pig) return {...pose(14,row===A.run ? phase*7%5 : 0),lift:0};
  if(row===A.death) return pose(13,4*Math.min(1,age/.85));
  if(row===A.stun || row===A.hit){
    const stunned=row===A.stun;
    const t=stunned ? .5+.5*Math.sin(time*6) : Math.sin(Math.PI*age/event.duration);
    return form ? pose(3,stunned ? 2+t : 1-t,0,true) : pose(12,stunned ? 3+t : 2*t);
  }
  if(row===A.run) return form ? pose(6,3+Math.sin(time*5)) : pose(0,phase*8%8,0,true,8);
  if(row===A.idle) return pose(form?5:0,2-2*Math.cos(time*2.6));
  const winding=event.phase==='windup';
  const t=Math.min(1,age/(winding ? event.windup : event.duration));
  const bank=form?5:0;
  if(row===A.attack){
    const extension=winding ? t**3 : (1-t)**2;
    return pose(bank+2,winding ? 3*t**1.7 : 3+t,extension*17);
  }
  if(row===A.Q){
    // Reveal his true face at the peak of the gaze without activating R.
    const reveal=form || (winding ? t>.75 : t<.46);
    return pose(reveal?8:3,winding ? 2*t : 2+2*t);
  }
  if(row===A.W) return pose(bank+4,winding ? 3*t : 3+t);
  if(row===A.E){
    const reach=winding ? t*t : 1-t*t;
    return pose(form?2:10,(form?3:4)*reach,12*reach,!!form);
  }
  return winding ? pose(11,4*t) : pose(5,2*t);
}
