import BoardStory from './BoardStory'
import GamesSection from './GamesSection'
import ProofSection from './ProofSection'
import TrainSection from './TrainSection'
import ReturnSection from './ReturnSection'
import CloseSection from './CloseSection'
import StickyBar from './StickyBar'
import Chapter from './Chapter'
import s from './story.module.css'

export default function ScrollStory() {
  return (
    <div className={s.story}>
      <StickyBar />
      <Chapter>
        <BoardStory />
        <GamesSection />
      </Chapter>
      <div className={s.folder}>
        <ProofSection />
        <TrainSection />
        <ReturnSection />
      </div>
      <CloseSection />
    </div>
  )
}
