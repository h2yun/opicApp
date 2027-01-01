let warning: string | null = null

/** 화면을 나가기 전에 물어볼 말을 정한다. null이면 묻지 않는다. */
export const setLeaveWarning = (message: string | null) => {
  warning = message
}
export const canLeave = () => warning === null || window.confirm(warning)
