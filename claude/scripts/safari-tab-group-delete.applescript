on showsGroup(windowName, groupName)
	return windowName is groupName or windowName starts with (groupName & " — ")
end showsGroup

on run arguments
	set groupName to item 1 of arguments
	tell application "Safari"
		if (count of windows) = 0 then return "left: Safari has no window"
		set windowId to id of front window
		set windowName to name of front window
		if not my showsGroup(windowName, groupName) then return "left: the front window shows \"" & windowName & "\", not the group, and switching it would disturb him"
		repeat with groupTab in tabs of window id windowId
			set tabUrl to URL of groupTab
			if tabUrl is missing value then set tabUrl to ""
			if not (tabUrl is "" or tabUrl starts with "favorites:" or tabUrl starts with "about:") then return "left: the group still holds " & tabUrl
		end repeat
	end tell
	tell application "System Events" to tell process "Safari"
		set deleteItem to menu item "Delete Tab Group" of menu "File" of menu bar 1
		if not (enabled of deleteItem) then return "left: Delete Tab Group is not available"
		click deleteItem
	end tell
	repeat 30 times
		delay 0.1
		tell application "System Events" to tell process "Safari"
			if exists sheet 1 of front window then
				if exists button "Delete" of sheet 1 of front window then
					click button "Delete" of sheet 1 of front window
				else
					return "left: Safari asked something unexpected in a sheet on his window"
				end if
			end if
		end tell
		tell application "Safari"
			if not (exists window id windowId) then return "deleted"
			if not my showsGroup(name of window id windowId, groupName) then return "deleted"
		end tell
	end repeat
	return "left: the window still shows the group after Delete Tab Group"
end run
