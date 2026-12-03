/** 车辆栏 — 选择当前车辆 + 展开添加新车表单。数据走 Query hooks。 */
import { useState, type FormEvent } from 'react'
import { useVehicles, useCreateVehicle } from '../hooks'
import type { Vehicle } from '../types'
import styles from './VehicleBar.module.css'

interface Props {
  selectedId: number | null
  onSelect: (id: number) => void
}

export default function VehicleBar({ selectedId, onSelect }: Props) {
  const [showAdd, setShowAdd] = useState(false)
  const [name, setName] = useState('')
  const [plate, setPlate] = useState('')
  const [mileage, setMileage] = useState('')

  const vehiclesQuery = useVehicles()
  const createVehicle = useCreateVehicle()
  const vehicles = vehiclesQuery.data ?? []

  // 首次加载到车辆但还没有选中项时，通知父组件选第一辆
  if (selectedId === null && vehicles.length > 0) {
    onSelect(vehicles[0].id)
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !mileage) return
    try {
      const v: Vehicle = await createVehicle.mutateAsync({
        name: name.trim(),
        plate: plate.trim() || undefined,
        initial_mileage: Number(mileage),
      })
      onSelect(v.id)
      setName('')
      setPlate('')
      setMileage('')
      setShowAdd(false)
    } catch {
      // v1 用 alert；这里后续替换为统一 toast
    }
  }

  if (vehiclesQuery.isPending) return <div className={styles.bar}>加载车辆…</div>

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        {vehicles.length > 0 && (
          <select
            className={styles.select}
            value={selectedId ?? ''}
            onChange={(e) => onSelect(Number(e.target.value))}
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}{v.plate ? `（${v.plate}）` : ''}
              </option>
            ))}
          </select>
        )}
        <button className={styles.addBtn} onClick={() => setShowAdd(!showAdd)}>
          {showAdd ? '收起' : vehicles.length === 0 ? '+ 添加第一辆车' : '+ 添加车辆'}
        </button>
      </div>

      {vehicles.length === 0 && !showAdd && (
        <p className={styles.emptyHint}>还没有车辆，先添加一辆开始记录吧</p>
      )}

      {showAdd && (
        <form className={styles.form} onSubmit={handleAdd}>
          <input placeholder="车辆名称" value={name} onChange={(e) => setName(e.target.value)} required />
          <input placeholder="车牌号（可选）" value={plate} onChange={(e) => setPlate(e.target.value)} />
          <input
            type="number"
            step="0.1"
            placeholder="初始里程 (km)"
            value={mileage}
            onChange={(e) => setMileage(e.target.value)}
            required
          />
          <button type="submit" className="btn-primary" disabled={createVehicle.isPending}>
            {createVehicle.isPending ? '添加中…' : '添加'}
          </button>
        </form>
      )}
    </div>
  )
}
