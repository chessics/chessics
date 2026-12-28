export const FILM_WAIT_SCRIPT = `;try{if(matchMedia('(prefers-reduced-motion: no-preference)').matches&&!(navigator.connection&&navigator.connection.saveData)){var d=document.documentElement.dataset;d.filmWait='on';setTimeout(function(){if(d.filmWait)d.filmWait='late'},1500)}}catch(e){}`
export function takeFilmWait(): string | undefined {
  const was = document.documentElement.dataset.filmWait
  delete document.documentElement.dataset.filmWait
  return was
}
