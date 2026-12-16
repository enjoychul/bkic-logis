/* 현장 구성표: 창고·구역·문·경보 기준. 실제 현장에 맞출 때는 이 파일만 고친다. */
window.LOGIS_CONFIG = {
  refreshSec: 30,
  limits: { humWarn: 65, humAlarm: 75, tempMin: 10, tempMax: 25, doorWarnMin: 30 },
  warehouses: [
    { id: 'la', name: '물류창고 A', short: '물류 A', kind: '물류', color: '#1F5EFF', dash: '', zones: 8,
      doors: [['d1', '도크 1'], ['d2', '도크 2'], ['d3', '도크 3'], ['en', '출입문']] },
    { id: 'lb', name: '물류창고 B', short: '물류 B', kind: '물류', color: '#C2410C', dash: '', zones: 8,
      doors: [['d1', '도크 1'], ['d2', '도크 2'], ['d3', '도크 3'], ['en', '출입문']] },
    { id: 'ma', name: '자재창고 A', short: '자재 A', kind: '자재', color: '#0B7A5C', dash: '7 4', zones: 4,
      doors: [['sh', '셔터'], ['en', '출입문']] },
    { id: 'mb', name: '자재창고 B', short: '자재 B', kind: '자재', color: '#7A4DD8', dash: '2 4', zones: 4,
      doors: [['sh', '셔터'], ['en', '출입문']] }
  ]
};
