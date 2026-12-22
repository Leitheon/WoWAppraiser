-- /purse lists your bags as text: Name;quantity;i<item id>[:bonus ids];v<vendor copper>[;b if soulbound]
-- Open the bank first and the bank is included too.
local bankOpen, includeBound = false, false
local frame

local function BagIndexes()
  local list, seen = {}, {}
  local function add(i)
    if i and not seen[i] then seen[i] = true; list[#list + 1] = i end
  end
  for i = 0, 5 do add(i) end -- backpack, four bags, reagent bag
  if bankOpen and Enum and Enum.BagIndex then
    for name, i in pairs(Enum.BagIndex) do
      if name == "Bank" or name == "Reagentbank" or name:match("^BankBag_%d") or name:match("^CharacterBankTab_%d") then add(i) end
    end
  end
  table.sort(list)
  return list
end

-- item:id:enchant:gem1-4:suffix:unique:level:spec:modifiers:context:numBonus:bonus1:...
local function LinkIds(link)
  local body = link:match("|Hitem:([^|]+)|h")
  if not body then return end
  local f = {}
  for part in (body .. ":"):gmatch("([^:]*):") do f[#f + 1] = part end
  local ids = { f[1] }
  for i = 1, tonumber(f[13] or "") or 0 do
    if f[13 + i] and f[13 + i] ~= "" then ids[#ids + 1] = f[13 + i] end
  end
  return table.concat(ids, ":")
end

local function BuildList()
  local order, stacks = {}, {}
  for _, bag in ipairs(BagIndexes()) do
    local ok, slots = pcall(C_Container.GetContainerNumSlots, bag)
    for slot = 1, ok and slots or 0 do
      local info = C_Container.GetContainerItemInfo(bag, slot)
      if info and info.hyperlink and (includeBound or not info.isBound) then
        local ids = LinkIds(info.hyperlink)
        if ids then
          local name = (info.hyperlink:match("|h%[(.-)%]|h") or ""):gsub("|A.-|a", ""):gsub("%s+$", "")
          local vendor = select(11, C_Item.GetItemInfo(info.hyperlink))
          local tail = "i" .. ids .. ((vendor and vendor > 0 and not info.hasNoValue) and ";v" .. vendor or "") .. (info.isBound and ";b" or "")
          local key = name .. "\n" .. tail
          if not stacks[key] then
            stacks[key] = { name = name, tail = tail, count = 0 }
            order[#order + 1] = stacks[key]
          end
          stacks[key].count = stacks[key].count + (info.stackCount or 1)
        end
      end
    end
  end
  table.sort(order, function(a, b)
    if a.name ~= b.name then return a.name < b.name end
    return a.tail < b.tail
  end)
  local lines = {}
  for i, s in ipairs(order) do lines[i] = s.name .. ";" .. s.count .. ";" .. s.tail end
  return table.concat(lines, "\n"), #lines
end

local function Refresh()
  local text, count = BuildList()
  frame.box:SetText(text)
  frame.status:SetText(count == 0 and "Nothing to list." or (count .. " items" .. (bankOpen and ", bank included" or "") .. ". Press Ctrl+C to copy."))
  frame.box:SetFocus()
  frame.box:HighlightText()
end

local function CreateWindow()
  frame = CreateFrame("Frame", "CoinpurseExportFrame", UIParent, "BasicFrameTemplateWithInset")
  frame:SetSize(460, 380)
  frame:SetPoint("CENTER")
  frame:SetFrameStrata("DIALOG")
  frame:SetMovable(true)
  frame:EnableMouse(true)
  frame:RegisterForDrag("LeftButton")
  frame:SetScript("OnDragStart", frame.StartMoving)
  frame:SetScript("OnDragStop", frame.StopMovingOrSizing)
  tinsert(UISpecialFrames, "CoinpurseExportFrame") -- Escape closes it

  local title = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  title:SetPoint("TOP", 0, -6)
  title:SetText("Coinpurse Export")

  local scroll = CreateFrame("ScrollFrame", nil, frame, "UIPanelScrollFrameTemplate")
  scroll:SetPoint("TOPLEFT", 14, -32)
  scroll:SetPoint("BOTTOMRIGHT", -34, 66)
  local box = CreateFrame("EditBox", nil, scroll)
  box:SetMultiLine(true)
  box:SetAutoFocus(false)
  box:SetFontObject(ChatFontNormal)
  box:SetWidth(400)
  box:SetScript("OnEscapePressed", function() frame:Hide() end)
  scroll:SetScrollChild(box)
  frame.box = box

  local check = CreateFrame("CheckButton", nil, frame, "UICheckButtonTemplate")
  check:SetPoint("BOTTOMLEFT", 12, 32)
  local label = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  label:SetPoint("LEFT", check, "RIGHT", 2, 0)
  label:SetText("Include soulbound items (vendor value only)")
  check:SetScript("OnClick", function(self) includeBound = self:GetChecked() and true or false; Refresh() end)

  frame.status = frame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  frame.status:SetPoint("BOTTOMLEFT", 18, 16)
end

local events = CreateFrame("Frame")
events:RegisterEvent("BANKFRAME_OPENED")
events:RegisterEvent("BANKFRAME_CLOSED")
events:SetScript("OnEvent", function(_, event) bankOpen = event == "BANKFRAME_OPENED" end)

SLASH_COINPURSEEXPORT1 = "/purse"
SLASH_COINPURSEEXPORT2 = "/coinpurse"
SlashCmdList.COINPURSEEXPORT = function()
  if not frame then CreateWindow() end
  frame:Show()
  Refresh()
end
