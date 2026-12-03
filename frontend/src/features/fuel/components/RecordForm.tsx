/**
 * 加油录入表单 — 新建 / 编辑共用一份。
 *
 * 编辑态的关键机制：父组件用 key={editing?.id ?? 'new'} 让 React 在切换
 * 编辑目标时重新挂载本组件，因此 state 初始化直接读 editing 即可灌入数据，
 * 不需要 useEffect 同步（也就没有"副作用跑晚一步"的竞态）。
 */
import { useState, type FormEvent } from 'react'
import { useCreateRecord, useUpdateRecord } from '../hooks'
import type { FuelRecord } from '../types'
import styles from './RecordForm.module.css'

interface Props {
  vehicleId: number
  vehicleName: string
  editing?: FuelRecord | null
  onDone?: () => void
}

function today() {
  return new Date().toISOString().slice(0, 10)
}
function nowTime() {
  return new Date().toTimeString().slice(0, 5)
}

export default function RecordForm({ vehicleId, vehicleName, editing, onDone }: Props) {
  const [mileage, setMileage] = useState(editing ? String(editing.mileage) : '')
  const [volume, setVolume] = useState(editing ? String(editing.fuel_volume) : '')
  const [cost, setCost] = useState(editing ? String(editing.fuel_cost) : '')
  const [fullTank, setFullTank] = useState(editing ? editing.is_full_tank : true)
  const [note, setNote] = useState(editing?.note ?? '')
  const [date, setDate] = useState(editing ? editing.record_date.slice(0, 10) : today())
  const [time, setTime] = useState(editing ? editing.record_date.slice(11, 16) || '00:00' : nowTime())

  const createRecord = useCreateRecord()
  const updateRecord = useUpdateRecord()
  const isEditing = editing != null
  const pending = createRecord.isPending || updateRecord.isPending

  function reset() {
    setMileage('')
    setVolume('')
    setCost('')
    setNote('')
    setFullTank(true)
    setDate(today())
    setTime(nowTime())
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!mileage || !volume || !cost) return
    const payload = {
      mileage: Number(mileage),
      fuel_volume: Number(volume),
      fuel_cost: Number(cost),
      is_full_tank: fullTank,
      note: note || undefined,
      record_date: `${date}T${time}`,
    }
    try {
      if (editing) {
        await updateRecord.mutateAsync({ id: editing.id, payload })
      } else {
        await createRecord.mutateAsync({ vehicle_id: vehicleId, ...payload })
      }
      reset()
      onDone?.()
    } catch {
      // 后续接统一 toast
    }
  }

  function handleCancel() {
    reset()
    onDone?.()
  }

  return (
    <form className={`${styles.form} ${isEditing ? styles.editing : ''}`} onSubmit={handleSubmit}>
      <div className={styles.header}>
        <span className={styles.dot} />
        <span>{vehicleName}</span>
        <span className={styles.headerNote}>{isEditing ? `编辑记录 #${editing!.id}` : '加油记录'}</span>
      </div>

      <div className={styles.grid}>
        <label className={styles.field}>
          <span>里程</span>
          <div className={styles.inputWrap}>
            <input type="number" step="0.1" min="0" placeholder="8888.8" value={mileage} onChange={(e) => setMileage(e.target.value)} required />
            <span className={styles.unit}>km</span>
          </div>
        </label>
        <label className={styles.field}>
          <span>油量</span>
          <div className={styles.inputWrap}>
            <input type="number" step="0.01" min="0" placeholder="38.50" value={volume} onChange={(e) => setVolume(e.target.value)} required />
            <span className={styles.unit}>L</span>
          </div>
        </label>
        <label className={styles.field}>
          <span>金额</span>
          <div className={styles.inputWrap}>
            <input type="number" step="0.01" min="0" placeholder="300.00" value={cost} onChange={(e) => setCost(e.target.value)} required />
            <span className={styles.unit}>¥</span>
          </div>
        </label>
        <label className={styles.field}>
          <span>日期</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className={styles.field}>
          <span>时间</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
        </label>
        <div className={styles.field}>
          <span>加满油</span>
          <button
            type="button"
            className={`${styles.fullTankBtn} ${fullTank ? styles.fullTankOn : ''}`}
            aria-pressed={fullTank}
            onClick={() => setFullTank((v) => !v)}
          >
            {fullTank && (
              <svg className={styles.checkIcon} viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 6.2 L4.8 9 L10 3.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            <span>{fullTank ? '已加满' : '未加满'}</span>
          </button>
        </div>
      </div>

      <div className={styles.bottomRow}>
        <input
          className={styles.note}
          placeholder="备注（可选）"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {isEditing && (
          <button type="button" className={styles.cancel} onClick={handleCancel} disabled={pending}>
            取消
          </button>
        )}
        <button type="submit" className={`${styles.submit} btn-primary`} disabled={pending}>
          {pending ? '保存中…' : isEditing ? '更新记录' : '保存记录'}
        </button>
      </div>
    </form>
  )
}
