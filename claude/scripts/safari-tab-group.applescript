on sidebarRows()
	tell application "System Events" to tell process "Safari"
		return rows of outline 1 of scroll area 1 of splitter group 1 of front window
	end tell
end sidebarRows

on rowNameOf(sidebarRow)
	tell application "System Events"
		try
			set rowCell to UI element 1 of UI element 1 of sidebarRow
		on error
			return ""
		end try
		repeat with child in UI elements of rowCell
			if role of child is in {"AXTextField", "AXStaticText"} then
				set childValue to value of child
				if childValue is missing value then return ""
				return childValue as text
			end if
		end repeat
	end tell
	return ""
end rowNameOf

on groupRows()
	set groupRowList to {}
	set inUngroupedTabs to false
	repeat with sidebarRow in sidebarRows()
		tell application "System Events" to set rowLevel to value of attribute "AXDisclosureLevel" of sidebarRow
		if rowLevel = 0 then
			set headerName to rowNameOf(sidebarRow)
			set inUngroupedTabs to headerName ends with " Tab" or headerName ends with " Tabs"
		end if
		if rowLevel = 1 and not inUngroupedTabs then set end of groupRowList to contents of sidebarRow
	end repeat
	return groupRowList
end groupRows

on groupNames()
	set names to {}
	repeat with groupRow in groupRows()
		set end of names to rowNameOf(groupRow)
	end repeat
	return names
end groupNames

on groupRowNamed(wantedName)
	repeat with groupRow in groupRows()
		if rowNameOf(groupRow) is wantedName then return contents of groupRow
	end repeat
	return missing value
end groupRowNamed

on newGroupRow(namesBefore)
	repeat with groupRow in groupRows()
		set rowName to rowNameOf(groupRow)
		if rowName starts with "Untitled" and namesBefore does not contain rowName then return contents of groupRow
	end repeat
	return missing value
end newGroupRow

on showsGroup(windowId, groupName)
	tell application "Safari" to set windowName to name of window id windowId
	return windowName is groupName or windowName starts with (groupName & " — ")
end showsGroup

on showGroup(windowId, groupName)
	repeat with attempt from 1 to 30
		if showsGroup(windowId, groupName) then return true
		if attempt mod 10 = 1 then
			set groupRow to groupRowNamed(groupName)
			if groupRow is not missing value then
				tell application "System Events" to set selected of groupRow to true
			end if
		end if
		delay 0.1
	end repeat
	return false
end showGroup

on run arguments
	set groupName to item 1 of arguments
	set pageUrls to rest of arguments
	tell application "Safari"
		if (count of windows) = 0 then make new document
		activate
	end tell
	delay 0.3
	tell application "Safari" to set windowId to id of front window
	try
		set namesBefore to groupNames()
	on error
		return "not opened: Safari's sidebar could not be read, so no group was made or renamed"
	end try
	if namesBefore contains groupName then
		set how to "opened in the existing group"
	else
		tell application "System Events" to tell process "Safari"
			click menu item "New Empty Tab Group" of menu "File" of menu bar 1
		end tell
		set newRow to missing value
		repeat 50 times
			set newRow to newGroupRow(namesBefore)
			if newRow is not missing value then exit repeat
			delay 0.1
		end repeat
		if newRow is missing value then return "not opened: Safari showed no new Untitled group in the sidebar"
		tell application "System Events"
			set nameField to text field 1 of UI element 1 of UI element 1 of newRow
			set focused of nameField to true
			set value of nameField to groupName
			perform action "AXConfirm" of nameField
		end tell
		set how to "opened in a new group"
	end if
	if not showGroup(windowId, groupName) then return "not opened: the window did not switch to the group \"" & groupName & "\""
	tell application "Safari"
		set openUrls to {}
		repeat with groupTab in tabs of window id windowId
			set tabUrl to URL of groupTab
			if tabUrl is missing value then set tabUrl to ""
			if tabUrl is "http://localhost:4990/" or tabUrl starts with "http://localhost:4990/#" or tabUrl starts with "http://localhost:4990/?" then return "not opened: the group \"" & groupName & "\" holds the work page"
			set end of openUrls to tabUrl
		end repeat
		set blankTab to missing value
		if (count of openUrls) = 1 then
			set onlyUrl to item 1 of openUrls
			if onlyUrl is "" or onlyUrl starts with "favorites:" or onlyUrl starts with "about:" then set blankTab to tab 1 of window id windowId
		end if
		repeat with pageUrl in pageUrls
			set pageUrl to pageUrl as text
			if openUrls does not contain pageUrl then
				if blankTab is not missing value then
					set URL of blankTab to pageUrl
					set blankTab to missing value
				else
					tell window id windowId to make new tab at end of tabs with properties {URL:pageUrl}
				end if
				set end of openUrls to pageUrl
			end if
		end repeat
	end tell
	return how
end run
