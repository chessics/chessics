export const FILM_WAIT_SCRIPT = `;try{if(matchMedia('(prefers-reduced-motion: no-preference)').matches&&!(navigator.connection&&navigator.connection.saveData)){var d=document.documentElement;d.dataset.filmWait='';setTimeout(function(){delete d.dataset.filmWait},1500)}}catch(e){}`
export const endFilmWait = () => { delete document.documentElement.dataset.filmWait }
