import pb from '@/lib/pocketbase/client'
import type { UserProfile } from '@/lib/types'

export type LetterSubmissionStatus = 'novo' | 'impresso'

export interface CartaSubmission {
  id: string
  collectionId: string
  collectionName: string
  customer?: string
  customer_name: string
  template: string
  size: string
  paper_color: string
  faces_data: unknown
  front_image: string
  back_image: string
  status: LetterSubmissionStatus
  created: string
  updated: string
  expand?: { customer?: UserProfile }
}

const COLLECTION = 'carta_submissions'

export const letterSubmissionsService = {
  submit: (form: FormData) => pb.collection(COLLECTION).create<CartaSubmission>(form),
  list: () =>
    pb
      .collection(COLLECTION)
      .getFullList<CartaSubmission>({ sort: '-created', expand: 'customer' }),
  updateStatus: (id: string, status: LetterSubmissionStatus) =>
    pb.collection(COLLECTION).update<CartaSubmission>(id, { status }),
  remove: (id: string) => pb.collection(COLLECTION).delete(id),
  fileUrl: (record: CartaSubmission, file: string, download = false) =>
    pb.files.getURL(record, file, download ? { download: true } : {}),
}
