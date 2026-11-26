export interface SheetValues {
  [key: string]: string
}

export interface SheetField {
  key: string
  label: string
  kind?: 'text' | 'number' | 'textarea' | 'select'
  min?: number
  max?: number
  defaultValue?: string
  options?: { value: string; label: string }[]
  detail?: (values: SheetValues) => string | undefined
}

export interface SheetSection {
  title: string
  fields: SheetField[]
}

export interface SheetMetric {
  label: string
  value: string
}

export interface CharacterTemplate {
  title: string
  sections: SheetSection[]
  metrics: (values: SheetValues) => SheetMetric[]
}
