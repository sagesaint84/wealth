const targets=new WeakMap();
function attach(target){
 if(!target || typeof target!=="object")return target;
 const previousDispatch=typeof target.dispatchEvent==="function"?target.dispatchEvent.bind(target):null;
 const listeners=new Map();targets.set(target,listeners);
 target.addEventListener=(type,fn)=>{if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);};
 target.removeEventListener=(type,fn)=>listeners.get(type)?.delete(fn);
 target.dispatchEvent=event=>{for(const fn of [...(listeners.get(event.type)||[])])fn.call(target,event);if(previousDispatch)previousDispatch(event);return true;};
 return target;
}
module.exports={attach};
