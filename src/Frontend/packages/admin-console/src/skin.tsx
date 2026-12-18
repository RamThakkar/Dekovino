import { createContext, useContext, type ReactNode } from "react"

/**
 * Which look the shared screens wear. Admin keeps "default"; the Designer app wraps its screens in
 * <DesignerSkin> to get the layout of its approved design (icon tiles on rows, a record count in the
 * search row, a "Select a record" panel, the pager always shown). Behaviour is the same in both.
 */
const Skin = createContext<"default" | "designer">("default")
export const useSkin = () => useContext(Skin)

export function DesignerSkin({ children }: { children: ReactNode }) {
  return <Skin.Provider value="designer"><div className="designer-skin">{children}</div></Skin.Provider>
}
