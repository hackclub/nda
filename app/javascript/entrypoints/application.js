import "./application.css"

const flagUrls = Object.fromEntries(
  Object.entries(import.meta.glob("../flags/*.svg", { eager: true, query: "?url", import: "default" }))
    .map(([path, url]) => [path.split("/").pop().replace(".svg", ""), url])
)
const flagFor = code =>
  flagUrls[[...code.toUpperCase()].map(letter => (0x1f1e6 + letter.charCodeAt(0) - 65).toString(16)).join("-")]

const enhanceCountrySelect = (root, select) => {
  const flag = root.querySelector("[data-country-flag]")
  const button = document.createElement("button")
  button.type = "button"
  button.className = "country-button"
  button.setAttribute("aria-haspopup", "listbox")
  button.setAttribute("aria-expanded", "false")
  const label = document.createElement("span")
  button.append(flag, label)
  root.prepend(button)
  root.classList.add("is-enhanced")
  select.tabIndex = -1

  const popover = document.createElement("div")
  popover.className = "country-popover"
  popover.hidden = true
  popover.innerHTML = `<input type="search" class="country-search" role="combobox" aria-expanded="true" aria-controls="country-listbox"
    aria-autocomplete="list" autocomplete="off" placeholder="Search countries">
    <ul class="country-options" id="country-listbox" role="listbox" aria-label="Country"></ul>
    <p class="country-empty" hidden>No countries match that search.</p>`
  root.append(popover)
  const search = popover.querySelector("input"), list = popover.querySelector("ul"), empty = popover.querySelector("p")
  const fold = text => text.normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase()

  const options = [...select.options].filter(option => option.value).map((option, index) => {
    const item = document.createElement("li")
    item.id = `country-option-${index}`
    item.role = "option"
    item.dataset.value = option.value
    item.innerHTML = `<img alt="" width="22" height="22" loading="lazy" decoding="async" src="${flagFor(option.dataset.code)}"><span></span>`
    item.lastChild.textContent = option.value
    return { item, option, haystack: fold(option.value), code: option.dataset.code }
  })
  list.append(...options.map(entry => entry.item))

  let active = null
  const setActive = entry => {
    active = entry
    options.forEach(other => other.item.classList.toggle("is-active", other === entry))
    search.setAttribute("aria-activedescendant", entry ? entry.item.id : "")
    entry?.item.scrollIntoView({ block: "nearest" })
  }
  const shown = () => options.filter(entry => !entry.item.hidden)
  const sync = () => {
    const selected = select.selectedOptions[0]
    const url = selected?.dataset.code && flagFor(selected.dataset.code)
    if (url) flag.src = url
    flag.hidden = !url
    label.textContent = selected?.value || "Select your country"
    label.classList.toggle("is-placeholder", !selected?.value)
    options.forEach(entry => entry.item.setAttribute("aria-selected", String(entry.option.selected)))
  }
  const filter = () => {
    const query = fold(search.value.trim())
    options.forEach(entry => {
      entry.item.hidden = Boolean(query) && !entry.haystack.includes(query) && !entry.code.startsWith(query)
    })
    empty.hidden = shown().length > 0
    setActive(shown().find(entry => entry.option.selected) || shown()[0] || null)
  }
  const open = () => {
    popover.hidden = false
    button.setAttribute("aria-expanded", "true")
    search.value = ""
    filter()
    search.focus()
  }
  const close = ({ focus } = {}) => {
    popover.hidden = true
    button.setAttribute("aria-expanded", "false")
    if (focus) button.focus()
  }
  const commit = entry => {
    if (!entry) return
    select.value = entry.option.value
    select.dispatchEvent(new Event("change", { bubbles: true }))
    sync()
    close({ focus: true })
  }

  button.addEventListener("click", () => (popover.hidden ? open() : close({ focus: true })))
  select.addEventListener("change", sync)
  search.addEventListener("input", filter)
  list.addEventListener("pointerdown", event => event.preventDefault())
  list.addEventListener("click", event => commit(options.find(entry => entry.item === event.target.closest("li"))))
  search.addEventListener("keydown", event => {
    const visible = shown(), step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step) setActive(visible[Math.min(Math.max(visible.indexOf(active) + step, 0), visible.length - 1)] || active)
    else if (event.key === "Enter") commit(active)
    else if (event.key === "Escape") close({ focus: true })
    else return
    event.preventDefault()
  })
  root.addEventListener("focusout", event => { if (!root.contains(event.relatedTarget)) close() })
  document.addEventListener("pointerdown", event => { if (!root.contains(event.target)) close() })
  sync()
}

const wizard = document.querySelector("[data-wizard]")
if (wizard) {
  const form = wizard.querySelector("[data-wizard-form]")
  const panels = [...wizard.querySelectorAll("[data-step]")]
  const progress = [...wizard.querySelectorAll(".progress-step")]
  let step = Number(wizard.dataset.initialStep) || 1
  const show = (next, scroll = true) => {
    step = next
    panels.forEach(panel => { panel.hidden = Number(panel.dataset.step) !== step })
    progress.forEach((item, index) => item.classList.toggle("active", index < step))
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const valid = number => [...panels[number - 1].querySelectorAll("[required]")].every(field => field.reportValidity())
  const value = name => form.elements[name]?.value.trim() || ""
  const escapeHtml = string => string.replace(/[&<>'"]/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "'":"&#39;", '"':"&quot;" })[char])
  const updatePledge = () => {
    const birthday = new Date(`${value("user[birthdate]")}T12:00:00`), today = new Date()
    let age = today.getFullYear() - birthday.getFullYear()
    if (today < new Date(today.getFullYear(), birthday.getMonth(), birthday.getDate())) age--
    const name = `${value("user[legal_first_name]")} ${value("user[legal_last_name]")}`.trim()
    wizard.querySelector("[data-signing-name]").textContent = name && ` (${name})`
    const location = [value("user[city]"), value("user[region]"), value("user[country]")].filter(Boolean).join(", ")
    wizard.querySelector("[data-pledge-intro]").innerHTML =
      `My name is <strong>${escapeHtml(name)}</strong>. I am <strong>${age}</strong> years old. I currently live in <strong>${escapeHtml(location)}</strong>.`
    const minor = age >= 0 && age < 18, cosigner = wizard.querySelector("[data-cosigner]")
    cosigner.hidden = !minor
    cosigner.querySelectorAll("input").forEach(input => { input.required = minor })
  }
  updatePledge()
  show(step, false)
  wizard.querySelectorAll("[data-next]").forEach(button => button.addEventListener("click", () => { updatePledge(); if (valid(step)) show(step + 1) }))
  wizard.querySelectorAll("[data-back]").forEach(button => button.addEventListener("click", () => show(step - 1)))
  const fileInput = form.elements.identity_video
  const dropzone = wizard.querySelector("[data-dropzone]")
  const fileLabel = dropzone.querySelector("strong")
  const defaultFileLabel = fileLabel.innerHTML
  const fileError = wizard.querySelector("[data-upload-error]")
  const removeFile = wizard.querySelector("[data-remove-file]")
  const allowedVideoTypes = new Set(["video/mp4", "video/webm"])
  const updateFile = () => {
    const file = fileInput.files[0]
    let error = ""
    fileInput.setCustomValidity("")
    dropzone.classList.remove("is-invalid")
    fileError.hidden = true
    removeFile.hidden = !file
    if (!file) {
      fileLabel.innerHTML = defaultFileLabel
      return
    }

    fileLabel.textContent = file.name
    const allowedExtension = /\.(mp4|webm)$/i.test(file.name)
    if (!allowedExtension || (file.type && !allowedVideoTypes.has(file.type))) error = "Choose an MP4 or WebM video."
    else if (file.size > 25 * 1024 * 1024) error = "Choose a video that is 25 MB or smaller."
    if (error) {
      fileInput.setCustomValidity(error)
      dropzone.classList.add("is-invalid")
      fileError.textContent = error
      fileError.hidden = false
    }
  }
  const country = form.elements["user[country]"]
  enhanceCountrySelect(wizard.querySelector("[data-country]"), country)
  country.addEventListener("change", updatePledge)
  form.elements["user[birthdate]"].addEventListener("change", updatePledge)
  fileInput.addEventListener("change", updateFile)
  removeFile.addEventListener("click", () => { fileInput.value = ""; updateFile() })
  const uploadStatus = wizard.querySelector("[data-processing-status]")
  const uploadLabel = uploadStatus.querySelector("[data-upload-label]"), uploadDetail = uploadStatus.querySelector("[data-upload-detail]")
  const uploadProgress = uploadStatus.querySelector("[data-upload-progress]"), defaultUploadDetail = uploadDetail.textContent
  const submit = form.querySelector("[data-submit-label]"), submitBack = submit.parentElement.querySelector("[data-back]")
  const setUploading = uploading => {
    form.toggleAttribute("aria-busy", uploading)
    submit.disabled = submitBack.disabled = uploading
    submit.value = uploading ? "Uploading video…" : "Submit video & sign"
  }
  const uploadFailed = () => {
    setUploading(false)
    uploadStatus.classList.add("is-failed")
    uploadLabel.textContent = "The upload didn't go through."
    uploadDetail.textContent = "Check your connection and try again. Your answers are still filled in."
  }
  form.addEventListener("submit", event => {
    setUploading(true)
    uploadStatus.hidden = false
    uploadStatus.classList.remove("is-failed")
    uploadLabel.textContent = "Uploading your video…"
    uploadDetail.textContent = defaultUploadDetail
    uploadProgress.value = 0

    // A plain form submit reports no progress, so send it ourselves. Every outcome of `create` is a redirect, which
    // the request follows; the signature page answers an XHR with an empty 204 and keeps the flash, so navigating to
    // where the request ended up shows the page as a normal submit would have.
    event.preventDefault()
    const request = new XMLHttpRequest()
    request.open("POST", form.action)
    request.setRequestHeader("X-Requested-With", "XMLHttpRequest")
    request.upload.addEventListener("progress", ({ lengthComputable, loaded, total }) => {
      if (!lengthComputable) return
      const percent = Math.round((loaded / total) * 100)
      uploadProgress.value = percent
      uploadLabel.textContent = `Uploading your video… ${percent}%`
    })
    request.upload.addEventListener("load", () => {
      uploadProgress.removeAttribute("value")
      uploadLabel.textContent = "Saving your video…"
    })
    request.addEventListener("load", () => {
      if (request.status >= 400) return uploadFailed()
      window.location.replace(request.responseURL || window.location.href)
    })
    request.addEventListener("error", uploadFailed)
    request.send(new FormData(form))
  })
}

document.querySelectorAll("[data-local-time]").forEach(element => {
  const date = new Date(element.dateTime)
  if (!Number.isNaN(date.valueOf())) element.textContent = date.toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" })
})

document.querySelector("[data-print]")?.addEventListener("click", () => window.print())

const statusCheck = document.querySelector("[data-status-check]")
if (statusCheck) {
  const input = statusCheck.elements.q, button = statusCheck.querySelector("button")
  const result = document.querySelector("[data-status-check-result]")
  let pending

  // Accepts a member ID, @ID, a pasted mention (<@U123|name>), a Slack profile link, or an email address.
  const parse = raw => {
    const value = raw.trim()
    const id = value.match(/<@([UW][A-Z0-9]{8,20})(?:\|[^>]*)?>/i) || value.match(/slack\.com\/(?:team|user)\/([UW][A-Z0-9]{8,20})\b/i) ||
      value.match(/^([UW][A-Z0-9]{8,20})$/i) || value.match(/^@([UW][A-Z0-9]{8,20})$/)
    if (id) return { kind: "slack", value: id[1].toUpperCase() }
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return { kind: "email", value: value.toLowerCase() }
    return { kind: value.startsWith("@") ? "handle" : "invalid", value }
  }

  const element = (tag, className, text) => Object.assign(document.createElement(tag), className ? { className } : {}, text ? { textContent: text } : {})
  const show = (state, title, detail, actions = []) => {
    const heading = element("h2", null, title), actionRow = element("div", "status-check-actions")
    heading.prepend(element("span", "status-check-dot"))
    actionRow.append(...actions)
    result.className = `status-check-result is-${state}`
    result.replaceChildren(heading, element("p", null, detail), ...(actions.length ? [ actionRow ] : []))
    result.hidden = false
  }

  const check = async () => {
    const query = parse(input.value)
    history.replaceState(null, "", query.kind === "slack" ? `?q=${query.value}` : location.pathname)
    if (query.kind === "handle") return show("error", "Use their member ID", "Slack display names can't be looked up. Open their Slack profile, choose Copy member ID from the More menu, and paste it here.")
    if (query.kind === "invalid") return show("error", "Not a Slack ID or email", "Slack member IDs start with U or W, like U0123ABCDEF.")

    pending?.abort()
    pending = new AbortController()
    const api = `/api/v1/nda_status/${encodeURIComponent(query.value)}`, who = query.value
    button.disabled = true; button.textContent = "Checking…"
    try {
      const response = await fetch(api, { signal: pending.signal, headers: { Accept: "application/json" } })
      if (response.status === 429) return show("error", "Too many lookups", `Wait ${response.headers.get("Retry-After") || "a second"} seconds and try again.`)
      const data = await response.json()
      if (response.status === 400) return show("error", "Not a Slack ID or email", "Slack member IDs start with U or W, like U0123ABCDEF.")
      if (!response.ok) throw new Error()

      const raw = Object.assign(element("a", null, "View JSON"), { href: api })
      const actions = [ raw ]
      if (query.kind === "slack") {
        const copy = element("button", "link-button", "Copy link")
        copy.type = "button"
        copy.addEventListener("click", async () => {
          await navigator.clipboard.writeText(location.href)
          copy.textContent = "Copied"
          setTimeout(() => { copy.textContent = "Copy link" }, 1500)
        })
        actions.push(copy)
      }
      if (data.status === "signed") {
        const date = new Date(data.signed_at).toLocaleDateString(undefined, { dateStyle: "long" })
        const where = data.signature_type === "legacy" ? "through the previous signing system" : "on this site"
        show("signed", "NDA signed", `${who} signed version ${data.nda_version} on ${date}, ${where}.`, actions)
      } else {
        show("missing", "Not signed", `${who} has no approved NDA on record. The current version is ${data.nda_version}.`, actions)
      }
    } catch (error) {
      if (error.name !== "AbortError") show("error", "Lookup failed", "The status API didn't answer. Try again in a moment.")
    } finally {
      button.disabled = false; button.textContent = "Check"
    }
  }

  statusCheck.addEventListener("submit", event => { event.preventDefault(); check() })
  const initial = new URLSearchParams(location.search).get("q")
  if (initial) { input.value = initial; check() }
}

if (document.querySelector("[data-import-pending], [data-signature-processing]")) setTimeout(() => window.location.reload(), 3000)

const resendNote = document.querySelector("[data-resend-in]")
if (resendNote) setTimeout(() => {
  document.querySelector(".challenge-resend").hidden = false
  resendNote.remove()
}, Number(resendNote.dataset.resendIn) * 1000)

document.querySelectorAll("form[data-confirm]:not(.admin-actions-panel form)").forEach(form => form.addEventListener("submit", event => {
  if (!window.confirm(form.dataset.confirm)) event.preventDefault()
}))


// Popovers use the browser's top layer so the scrolling table cannot clip them.
function initializeAdminMenus() {
  const shell = document.querySelector(".admin-shell")
  if (!shell) return
  let submitting = false
  shell.querySelectorAll(".admin-actions-menu").forEach(menu => {
    const panel = menu.querySelector(".admin-actions-panel")
    const summary = menu.querySelector("summary")
    if (typeof panel.showPopover === "function") {
      panel.setAttribute("popover", "auto")
      const position = () => {
        if (!panel.matches(":popover-open")) return
        const anchor = summary.getBoundingClientRect()
        const gap = 8, margin = 12
        panel.style.maxHeight = `${Math.max(80, window.innerHeight - margin * 2)}px`
        const bounds = panel.getBoundingClientRect()
        const below = anchor.bottom + gap
        const top = below + bounds.height <= window.innerHeight - margin ? below : anchor.top - gap - bounds.height
        panel.style.left = `${Math.max(margin, Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - margin))}px`
        panel.style.top = `${Math.max(margin, Math.min(top, window.innerHeight - bounds.height - margin))}px`
      }
      menu.addEventListener("toggle", () => {
        if (menu.open) {
          if (!panel.matches(":popover-open")) panel.showPopover()
          position()
        } else if (panel.matches(":popover-open")) panel.hidePopover()
      })
      panel.addEventListener("toggle", event => {
        if (event.newState === "closed") menu.open = false
      })
      // Capture scroll also covers horizontal movement inside the table.
      const reposition = () => {
        if (!menu.isConnected) {
          window.removeEventListener("resize", reposition)
          window.removeEventListener("scroll", reposition, true)
        } else position()
      }
      window.addEventListener("resize", reposition)
      window.addEventListener("scroll", reposition, true)
    }

    panel.querySelectorAll("form").forEach(form => form.addEventListener("submit", async event => {
      event.preventDefault()
      if (submitting) return
      let reason
      if (form.dataset.reasonPrompt) {
        reason = window.prompt(`${form.dataset.confirm}\n\n${form.dataset.reasonPrompt}`)
        if (!reason?.trim()) return
      } else if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) return
      submitting = true
      const status = shell.querySelector(".admin-action-status")
      status.hidden = false
      status.classList.remove("is-error")
      status.textContent = "Submitting…"
      form.setAttribute("aria-busy", "true")
      const body = new FormData(form)
      if (reason !== undefined) body.set("reason", reason.trim())
      const submitter = event.submitter
      const submitLabel = submitter?.tagName === "INPUT" ? submitter.value : submitter?.textContent
      if (submitter?.tagName === "INPUT") submitter.value = "Submitting…"
      else if (submitter) submitter.textContent = "Submitting…"
      const controls = [...shell.querySelectorAll(".admin-actions-panel input, .admin-actions-panel button")]
      const enabled = controls.filter(control => !control.disabled)
      enabled.forEach(control => { control.disabled = true })
      try {
        const response = await fetch(form.action, {
          method: form.method, body, credentials: "same-origin",
          headers: { "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]').content }
        })
        if (!response.ok) throw new Error("The action could not be completed. Refresh to check the record before trying again.")
        const page = new DOMParser().parseFromString(await response.text(), "text/html")
        const updated = page.querySelector(".admin-shell")
        if (!updated) {
          window.location.assign(response.url)
          return
        }
        const messages = [...page.querySelectorAll(".flash")].map(flash => flash.textContent.trim())
        const newStatus = updated.querySelector(".admin-action-status")
        newStatus.hidden = false
        newStatus.textContent = messages.join(" ") || "Action completed."
        newStatus.classList.toggle("is-error", Boolean(page.querySelector(".flash-alert")))
        if (panel.hasAttribute("popover") && panel.matches(":popover-open")) panel.hidePopover()
        document.querySelectorAll(".flash").forEach(flash => flash.remove())
        shell.replaceWith(updated)
        initializeAdminMenus()
        newStatus.tabIndex = -1
        newStatus.focus()
      } catch (error) {
        status.classList.add("is-error")
        status.textContent = "The action could not be confirmed. Refresh to check the record before trying again."
        status.tabIndex = -1
        status.focus()
      } finally {
        submitting = false
        form.removeAttribute("aria-busy")
        if (submitter?.tagName === "INPUT") submitter.value = submitLabel
        else if (submitter) submitter.textContent = submitLabel
        enabled.forEach(control => { control.disabled = false })
      }
    }))
  })
}
initializeAdminMenus()
