import { AlertDialog, Button } from '@heroui/react'
import type { ReactNode } from 'react'
import { LuRotateCcw } from 'react-icons/lu'

/**
 * The button that resets the database, and what stands between pressing it and the rows that go:
 * a dialog that says what a reset does, to be confirmed or left.
 */
export function ResetDialog({
  label,
  title,
  cancel,
  confirm,
  onConfirm,
  children,
}: {
  readonly label: string
  readonly title: string
  readonly cancel: string
  readonly confirm: string
  readonly onConfirm: () => void
  readonly children: ReactNode
}) {
  return (
    <AlertDialog>
      <Button variant="danger-soft">
        <LuRotateCcw size={15} />
        {label}
      </Button>
      <AlertDialog.Backdrop>
        <AlertDialog.Container size="md">
          <AlertDialog.Dialog className="gap-4">
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>{title}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>{children}</AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="ghost">
                {cancel}
              </Button>
              <Button slot="close" variant="danger" onPress={onConfirm}>
                {confirm}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
